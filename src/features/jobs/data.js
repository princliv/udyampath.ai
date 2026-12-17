// Data access for jobs and cities, plus the learner's affordability preferences.

import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { collection, doc, getDoc, getDocs, query, where } from "firebase/firestore";
import { firestore } from "../../firebase/firebase";
import { CONTENT_TYPES, fetchRecruiterContent } from "../../firebase/recruiterContent";
import { useAuthUser } from "../pathway/api";
import { classifyJob, DEFAULT_BUFFER_PCT, findCity } from "../cost-of-living/lib/affordability";

async function getJson(path) {
  const response = await fetch(path);
  if (!response.ok) throw new Error(`Couldn't load ${path}.`);
  return response.json();
}

/**
 * City cost records. Admin edits in Firestore `cities` override the generated public/cities.json
 * city by city (DECISIONS D45); the file is the fallback, so the app works offline and before seeding.
 */
export async function loadCities() {
  const base = (await getJson("/cities.json")).cities;
  try {
    const snap = await getDocs(collection(firestore, "cities"));
    if (snap.empty) return base;
    const edited = Object.fromEntries(snap.docs.map((item) => [item.id, { id: item.id, ...item.data() }]));
    const merged = base.map((city) => (edited[city.id]?.costs ? { ...city, ...edited[city.id] } : city));
    const added = Object.values(edited).filter((city) => city.costs && !base.some((b) => b.id === city.id));
    return [...merged, ...added];
  } catch {
    return base;
  }
}

export function useCities() {
  return useQuery({
    queryKey: ["cities"],
    queryFn: loadCities,
    staleTime: 10 * 60_000,
  });
}

const MODE_WORDS = [
  ["remote", /remote|virtual|work from home|wfh/i],
  ["hybrid", /hybrid/i],
];

/** Map a legacy Recruiters/{uid}/jobs posting to the PLAN §6 job shape. */
export function fromRecruiterPosting(item, cities = []) {
  const text = `${item.mode || ""} ${item.type || ""}`;
  const mode = MODE_WORDS.find(([, pattern]) => pattern.test(text))?.[0] || "onsite";
  const place = String(item.location || item.city || "").toLowerCase();
  const known = new Set(cities.map((city) => city.id));
  const cityIds = Array.isArray(item.cityIds) && item.cityIds.length
    ? item.cityIds.filter((id) => known.has(id))
    : cities.filter((city) => place && (place.includes(city.name.toLowerCase()) || (city.aliases || []).some((alias) => place.includes(alias)))).map((city) => city.id);
  const company = item.company || item.recruiterEmail || "Recruiter";
  const salary = Number(item.salary) || null;
  return {
    id: `r-${item.id}`,
    source: "recruiter",
    recruiterId: item.recruiterId || "",
    kind: item.roleType === "Internship" ? "internship" : "job",
    company: { name: company, monogram: company.slice(0, 2).toUpperCase() },
    title: item.title || item.position || "Untitled role",
    mode,
    cityIds,
    // New postings carry a period. Older ones are a bare number: the engine applies the ₹1 lakh rule and flags it.
    salary: salary && ["month", "year"].includes(item.salaryPeriod)
      ? { min: salary, max: Number(item.salaryMax) || salary, period: item.salaryPeriod }
      : salary,
    level: item.level || "",
    experience: item.experience || "",
    skills: Array.isArray(item.skills) ? item.skills : [],
    responsibilities: item.description ? [item.description] : [],
    preferredBadgeFields: [],
    applyBy: item.applyBefore || new Date(Date.now() + 14 * 86_400_000).toISOString().slice(0, 10),
    postedAt: "",
    status: "open",
  };
}

export function useJobs() {
  const cities = useCities();
  return useQuery({
    queryKey: ["jobs", Boolean(cities.data)],
    queryFn: async () => {
      const seed = (await getJson("/jobs.json")).jobs;
      let posted = [];
      try {
        const items = await fetchRecruiterContent(CONTENT_TYPES.JOBS, { onlyPublished: true, includeExpired: false });
        posted = items.map((item) => fromRecruiterPosting(item, cities.data || []));
      } catch {
        // Recruiter postings are optional: the seed list still renders offline or without Firestore.
      }
      return [...posted, ...seed];
    },
    enabled: Boolean(cities.data),
    staleTime: 5 * 60_000,
  });
}

const PREFS_KEY = "jobs.prefs";
const DEFAULT_PREFS = { city: "", lifestyle: "medium", arrangement: "shared", savingsBufferPct: DEFAULT_BUFFER_PCT };

function readLocalPrefs() {
  try {
    return { ...DEFAULT_PREFS, ...JSON.parse(localStorage.getItem(PREFS_KEY) || "{}") };
  } catch {
    return DEFAULT_PREFS;
  }
}

/**
 * The city + lifestyle that "Recommended" is based on.
 * Starts from the signed-in profile (onboarding answers), falls back to what a guest typed last time.
 * Edits on the jobs page apply straight away and are remembered on this device.
 */
export function usePreferences() {
  const { user } = useAuthUser();
  const [prefs, setPrefs] = useState(readLocalPrefs);
  const [touched, setTouched] = useState(() => {
    try {
      return Boolean(localStorage.getItem(PREFS_KEY));
    } catch {
      return false;
    }
  });

  useEffect(() => {
    if (!user || touched) return undefined;
    let cancelled = false;
    getDoc(doc(firestore, "users", user.uid))
      .then((snap) => {
        if (cancelled || !snap.exists()) return;
        const data = snap.data();
        setPrefs((current) => ({
          ...current,
          city: data.location?.label || data.location?.cityId || current.city,
          lifestyle: data.preferences?.lifestyle || current.lifestyle,
          arrangement: data.preferences?.arrangement || current.arrangement,
          savingsBufferPct: data.preferences?.savingsBufferPct ?? current.savingsBufferPct,
        }));
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [user, touched]);

  const update = (patch) => {
    setTouched(true);
    setPrefs((current) => {
      const next = { ...current, ...patch };
      try {
        localStorage.setItem(PREFS_KEY, JSON.stringify(next));
      } catch {
        /* private mode: keep it in memory */
      }
      return next;
    });
  };

  return [prefs, update];
}

/** Jobs with their affordability verdict attached. */
export function useClassifiedJobs(prefs) {
  const cities = useCities();
  const jobs = useJobs();
  const value = useMemo(() => {
    const list = cities.data || [];
    const byId = Object.fromEntries(list.map((city) => [city.id, city]));
    const home = findCity(list, prefs.city);
    const user = { cityId: home?.id, lifestyle: prefs.lifestyle, arrangement: prefs.arrangement, savingsBufferPct: prefs.savingsBufferPct };
    const classified = (jobs.data || []).map((job) => ({ ...job, fit: classifyJob({ job, user, cities: byId }) }));
    return { cities: list, byId, home, jobs: classified };
  }, [cities.data, jobs.data, prefs]);
  return {
    ...value,
    loading: cities.isLoading || jobs.isPending,
    error: cities.error || jobs.error,
  };
}

/** The signed-in learner's Job-Ready badges (public registry, filtered to them). */
export function useMyBadges() {
  const { user } = useAuthUser();
  return useQuery({
    queryKey: ["my-badges", user?.uid],
    queryFn: async () => {
      const snap = await getDocs(query(collection(firestore, "badges"), where("uid", "==", user.uid)));
      return snap.docs.map((item) => ({ id: item.id, ...item.data() }));
    },
    enabled: Boolean(user),
    staleTime: 5 * 60_000,
  });
}

/** Badge fields a job prefers that the learner holds (merge.png: the badge boosts matching jobs). */
export function badgeMatch(job, badges = []) {
  const fields = new Set(badges.map((badge) => badge.field));
  return (job.preferredBadgeFields || []).filter((field) => fields.has(field));
}

export function cityNames(job, byId) {
  if (job.mode === "remote" && !job.cityIds.length) return "Anywhere in India";
  return job.cityIds.map((id) => byId[id]?.name || id).join(" · ");
}
