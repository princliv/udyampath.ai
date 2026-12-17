// Firestore + Functions access for the Hybrid Pathway. Pages use the hooks; logic stays in pathway.js.

import { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { onAuthStateChanged } from "firebase/auth";
import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  setDoc,
  where,
  writeBatch,
} from "firebase/firestore";
import { httpsCallable } from "firebase/functions";
import { ref, uploadBytes } from "firebase/storage";
import { auth, firestore, functions, storage } from "../../firebase/firebase";
import { slugify } from "../learn/catalog";
import { buildPathway, courseKey, creditId, planId } from "./pathway";

let specCache;

export async function loadSpecializations() {
  if (specCache) return specCache;
  const response = await fetch("/specializations.json");
  if (!response.ok) throw new Error("Could not load specializations.");
  const data = await response.json();
  specCache = (data.specializations || []).map((spec) => ({ ...spec, slug: slugify(spec.name) }));
  return specCache;
}

export function findSpecialization(specs, key) {
  const value = String(key || "");
  return specs.find((spec) => spec.slug === value || String(spec.id) === value) || null;
}

export function useAuthUser() {
  const [state, setState] = useState({ user: auth.currentUser, loading: !auth.currentUser });
  useEffect(() => onAuthStateChanged(auth, (user) => setState({ user, loading: false })), []);
  return state;
}

export function useSpecialization(slug) {
  return useQuery({
    queryKey: ["specializations"],
    queryFn: loadSpecializations,
    staleTime: Infinity,
    select: (specs) => findSpecialization(specs, slug),
  });
}

async function ownDocs(name, uid) {
  const snap = await getDocs(query(collection(firestore, name), where("uid", "==", uid)));
  return snap.docs.map((item) => ({ id: item.id, ...item.data() }));
}

export async function readPathwayData(uid, specId) {
  const [planSnap, credits, claims, enrollments] = await Promise.all([
    getDoc(doc(firestore, "pathwayPlans", planId(uid, specId))),
    ownDocs("pathwayCredits", uid),
    ownDocs("credentialClaims", uid),
    ownDocs("enrollments", uid),
  ]);
  return { plan: planSnap.exists() ? planSnap.data() : null, credits, claims, enrollments };
}

/** Everything the pathway screens need: the specialization, the learner's data and the computed course list. */
export function usePathway(slug) {
  const { user, loading: authLoading } = useAuthUser();
  const specQuery = useSpecialization(slug);
  const spec = specQuery.data || null;
  const dataQuery = useQuery({
    queryKey: ["pathway", user?.uid, spec?.slug],
    queryFn: () => readPathwayData(user.uid, spec.slug),
    enabled: Boolean(user && spec),
  });
  const items = useMemo(() => (spec ? buildPathway(spec, dataQuery.data || {}) : []), [spec, dataQuery.data]);
  const client = useQueryClient();
  return {
    user,
    spec,
    items,
    plan: dataQuery.data?.plan || null,
    loading: authLoading || specQuery.isLoading || (Boolean(user && spec) && dataQuery.isLoading),
    error: specQuery.error || dataQuery.error || null,
    notFound: !specQuery.isLoading && !spec,
    refresh: () => client.invalidateQueries({ queryKey: ["pathway", user?.uid, spec?.slug] }),
  };
}

export async function savePlan(uid, spec, { hasPriorKnowledge, known }) {
  const id = planId(uid, spec.slug);
  const existing = await getDoc(doc(firestore, "pathwayPlans", id));
  await setDoc(doc(firestore, "pathwayPlans", id), {
    uid,
    specId: spec.slug,
    specName: spec.name,
    hasPriorKnowledge: Boolean(hasPriorKnowledge),
    known: hasPriorKnowledge ? known : {},
    createdAt: existing.exists() ? existing.data().createdAt || Date.now() : Date.now(),
    updatedAt: Date.now(),
  });
}

export function usePreAssessmentStatus(courseKeys) {
  const { user } = useAuthUser();
  return useQuery({
    queryKey: ["pre-status", user?.uid || "guest", courseKeys.join(",")],
    queryFn: async () => {
      const call = httpsCallable(functions, "preAssessmentStatus");
      const response = await call({ courseIds: courseKeys });
      return response.data || {};
    },
    enabled: courseKeys.length > 0,
    retry: false,
    staleTime: 60_000,
  });
}

const PROOF_TYPES = /^(image\/|application\/pdf$)/;
export const MAX_PROOF_BYTES = 5 * 1024 * 1024;

export function proofProblem(file) {
  if (!file) return "";
  if (!PROOF_TYPES.test(file.type)) return "Upload a PDF or an image of the certificate.";
  if (file.size > MAX_PROOF_BYTES) return "The file is larger than 5 MB. Upload a smaller scan.";
  return "";
}

export async function submitCredentialClaim({ user, spec, course, institution, credentialId, url, file }) {
  let proofPath = "";
  let proofName = "";
  if (file) {
    const safeName = file.name.replace(/[^\w.-]+/g, "_").slice(-80);
    proofPath = `users/${user.uid}/credentials/${course.key}-${Date.now()}-${safeName}`;
    proofName = file.name;
    await uploadBytes(ref(storage, proofPath), file, { contentType: file.type });
  }
  const claimRef = doc(collection(firestore, "credentialClaims"));
  await setDoc(claimRef, {
    uid: user.uid,
    learnerName: user.displayName || "",
    learnerEmail: user.email || "",
    specId: spec.slug,
    specName: spec.name,
    courseKey: course.key,
    courseName: course.name,
    institution: institution.trim(),
    credentialId: credentialId.trim(),
    url: url.trim(),
    proofPath,
    proofName,
    status: "pending",
    createdAt: Date.now(),
  });
  return claimRef.id;
}

// ---- Admin ----

export async function readPendingClaims() {
  const snap = await getDocs(query(collection(firestore, "credentialClaims"), where("status", "==", "pending")));
  return snap.docs.map((item) => ({ id: item.id, ...item.data() })).sort((a, b) => a.createdAt - b.createdAt);
}

/** Approve or reject in one batch: the claim, the credit (on approval) and a notification for the learner. */
export async function reviewClaim(claim, { approve, reason = "", reviewerUid }) {
  const batch = writeBatch(firestore);
  const now = Date.now();
  batch.set(
    doc(firestore, "credentialClaims", claim.id),
    {
      status: approve ? "approved" : "rejected",
      reason: approve ? "" : reason.trim(),
      reviewerUid,
      reviewedAt: now,
    },
    { merge: true },
  );
  if (approve) {
    batch.set(doc(firestore, "pathwayCredits", creditId(claim.uid, claim.courseKey)), {
      uid: claim.uid,
      courseKey: claim.courseKey,
      method: "credential",
      claimId: claim.id,
      creditedAt: now,
    });
  }
  batch.set(doc(collection(firestore, "notifications", claim.uid, "items")), {
    type: "credential",
    title: approve ? `${claim.courseName} credited` : `${claim.courseName}: credential not accepted`,
    body: approve
      ? "Your credential was verified. The course now counts toward your specialization certificate."
      : `Reason: ${reason.trim()}. The course stays in your pathway; you can resubmit or take the test.`,
    link: `/specializations/${claim.specId}`,
    read: false,
    createdAt: now,
  });
  await batch.commit();
}

export { courseKey };
