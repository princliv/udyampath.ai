import { useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Award, CalendarClock, MapPin, Pencil, Search, X } from "lucide-react";
import { LIFESTYLES } from "../cost-of-living/lib/affordability";
import { AffordabilityChip, AffordabilityPanel, salaryLabel } from "./Affordability";
import { badgeMatch, cityNames, useClassifiedJobs, useMyBadges, usePreferences } from "./data";
import "./jobs.css";

const MODES = { all: "Any mode", onsite: "On-site", hybrid: "Hybrid", remote: "Remote" };
const MODE_LABEL = { onsite: "On-site", hybrid: "Hybrid", remote: "Remote" };
const RANK = { same_city: 0, remote: 1, recommended: 2, unknown: 3, not_recommended: 4 };

export function formatDate(value) {
  return new Date(value).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

function PrefsEditor({ prefs, cities, onChange, onClose }) {
  return (
    <div className="jb-prefs" role="group" aria-label="What recommendations are based on">
      <div className="jb-field">
        <label htmlFor="pref-city">Your city</label>
        <input id="pref-city" className="jb-input" list="jb-cities" value={prefs.city} onChange={(e) => onChange({ city: e.target.value })} placeholder="e.g. Indore" />
        <datalist id="jb-cities">
          {cities.map((city) => <option key={city.id} value={city.name} />)}
        </datalist>
      </div>
      <div className="jb-field">
        <label htmlFor="pref-life">Lifestyle</label>
        <select id="pref-life" className="jb-input" value={prefs.lifestyle} onChange={(e) => onChange({ lifestyle: e.target.value })}>
          {LIFESTYLES.map((value) => <option key={value} value={value}>{value[0].toUpperCase() + value.slice(1)}</option>)}
        </select>
      </div>
      <div className="jb-field">
        <label htmlFor="pref-arr">Living</label>
        <select id="pref-arr" className="jb-input" value={prefs.arrangement} onChange={(e) => onChange({ arrangement: e.target.value })}>
          <option value="shared">Shared flat</option>
          <option value="single">Living alone</option>
        </select>
      </div>
      <div className="jb-field">
        <label htmlFor="pref-buf">Savings target</label>
        <select id="pref-buf" className="jb-input" value={prefs.savingsBufferPct} onChange={(e) => onChange({ savingsBufferPct: Number(e.target.value) })}>
          {[0, 5, 10, 15, 20, 30].map((value) => <option key={value} value={value}>{value}% of in-hand</option>)}
        </select>
      </div>
      <button type="button" className="jb-btn jb-btn--light" onClick={onClose}>Done</button>
    </div>
  );
}

export function JobCard({ job, byId, badges = [] }) {
  const [open, setOpen] = useState(false);
  const panelId = `why-${job.id}`;
  return (
    <li className="jb-card" data-fit={job.fit.kind}>
      <div className="jb-card-head">
        <span className="jb-logo" aria-hidden="true">{job.company.monogram}</span>
        <div className="jb-card-title">
          <h3><Link to={`/jobs/${job.id}`} className="jb-card-link">{job.title}</Link></h3>
          <p className="jb-muted">{job.company.name}</p>
        </div>
      </div>
      <p className="jb-meta">
        <span><MapPin size={14} strokeWidth={1.75} aria-hidden="true" /> {cityNames(job, byId)}</span>
        <span className="jb-tag">{MODE_LABEL[job.mode]}</span>
        <span className="jb-tag">{job.kind === "internship" ? "Internship" : job.level}</span>
      </p>
      <p className="jb-salary">{salaryLabel(job.salary)}</p>
      <div className="jb-card-foot">
        <AffordabilityChip fit={job.fit} />
        {badgeMatch(job, badges).length ? (
          <span className="jb-chip jb-chip--gold"><Award size={14} strokeWidth={1.75} aria-hidden="true" /> Badge match · {badgeMatch(job, badges).join(", ")}</span>
        ) : job.preferredBadgeFields?.length ? (
          <span className="jb-chip jb-chip--neutral"><Award size={14} strokeWidth={1.75} aria-hidden="true" /> Prefers a Job-Ready badge in {job.preferredBadgeFields.join(", ")}</span>
        ) : null}
        {job.fit.takeHome ? (
          <button type="button" className="jb-why" aria-expanded={open} aria-controls={panelId} onClick={() => setOpen(!open)}>
            {open ? "Hide" : "Why?"}
          </button>
        ) : null}
        <span className="jb-muted jb-apply-by"><CalendarClock size={14} strokeWidth={1.75} aria-hidden="true" /> Apply by {formatDate(job.applyBy)}</span>
      </div>
      {open ? (
        <div id={panelId}>
          <AffordabilityPanel fit={job.fit} city={byId[job.fit.cityId]} />
        </div>
      ) : null}
    </li>
  );
}

/** /jobs — specialfeature3.png in the UI (DESIGN_PRINCIPLES §8 Jobs). */
export default function JobsPage() {
  const [params, setParams] = useSearchParams();
  const tab = params.get("tab") === "internships" ? "internships" : "jobs";
  const [prefs, setPrefs] = usePreferences();
  const [editing, setEditing] = useState(false);
  const [q, setQ] = useState("");
  const [mode, setMode] = useState("all");
  const [fitsOnly, setFitsOnly] = useState(false);
  const [badgeOnly, setBadgeOnly] = useState(false);
  const { data: badges = [] } = useMyBadges();
  const { jobs, cities, byId, home, loading, error } = useClassifiedJobs(prefs);

  const shown = useMemo(() => {
    const query = q.trim().toLowerCase();
    return jobs
      .filter((job) => (tab === "internships" ? job.kind === "internship" : job.kind === "job"))
      .filter((job) => mode === "all" || job.mode === mode)
      .filter((job) => !fitsOnly || ["remote", "same_city", "recommended"].includes(job.fit.kind))
      .filter((job) => !badgeOnly || badgeMatch(job, badges).length > 0)
      .filter((job) => !query || `${job.title} ${job.company.name} ${job.skills.join(" ")}`.toLowerCase().includes(query))
      // Badge matches first (merge.png), then fit, then the biggest surplus.
      .sort((a, b) => badgeMatch(b, badges).length - badgeMatch(a, badges).length || RANK[a.fit.kind] - RANK[b.fit.kind] || (b.fit.surplus ?? 0) - (a.fit.surplus ?? 0));
  }, [jobs, tab, mode, fitsOnly, badgeOnly, badges, q]);

  const counts = useMemo(() => {
    const scoped = jobs.filter((job) => (tab === "internships" ? job.kind === "internship" : job.kind === "job"));
    return {
      fits: scoped.filter((job) => ["remote", "same_city", "recommended"].includes(job.fit.kind)).length,
      total: scoped.length,
    };
  }, [jobs, tab]);

  const basis = home
    ? `${home.name} · ${prefs.lifestyle} lifestyle · ${prefs.arrangement === "shared" ? "shared flat" : "living alone"} · ${prefs.savingsBufferPct}% savings`
    : prefs.city
      ? `We don't have cost data for “${prefs.city}” yet. Pick a city from the list.`
      : "Tell us your city to see which jobs pay enough to live on.";

  return (
    <main className="jb-page">
      <div className="jb-wrap">
        <header className="jb-hero">
          <p className="jb-overline">Jobs and internships</p>
          <h1>Jobs that pay enough to live where they are</h1>
          <p className="jb-basis">
            <span>Based on: {basis}</span>
            {!editing ? (
              <button type="button" className="jb-btn jb-btn--light jb-btn--sm" onClick={() => setEditing(true)}>
                <Pencil size={14} strokeWidth={1.75} aria-hidden="true" /> Edit
              </button>
            ) : null}
          </p>
          {editing ? <PrefsEditor prefs={prefs} cities={cities} onChange={setPrefs} onClose={() => setEditing(false)} /> : null}
        </header>

        <div className="jb-tabs" role="tablist" aria-label="Listing type">
          {["jobs", "internships"].map((value) => (
            <button
              key={value}
              type="button"
              role="tab"
              aria-selected={tab === value}
              className={tab === value ? "jb-tab is-active" : "jb-tab"}
              onClick={() => setParams(value === "jobs" ? {} : { tab: value })}
            >
              {value === "jobs" ? "Jobs" : "Internships"}
            </button>
          ))}
        </div>

        <section className="jb-filters" aria-label="Filters">
          <div className="jb-field jb-field--grow">
            <label htmlFor="jb-q">Search</label>
            <div className="jb-search">
              <Search size={16} strokeWidth={1.75} aria-hidden="true" />
              <input id="jb-q" className="jb-input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Role, company or skill" />
              {q ? <button type="button" className="jb-clear" aria-label="Clear search" onClick={() => setQ("")}><X size={16} strokeWidth={1.75} /></button> : null}
            </div>
          </div>
          <div className="jb-field">
            <label htmlFor="jb-mode">Work mode</label>
            <select id="jb-mode" className="jb-input" value={mode} onChange={(e) => setMode(e.target.value)}>
              {Object.entries(MODES).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </div>
          <label className="jb-toggle">
            <input type="checkbox" checked={fitsOnly} onChange={(e) => setFitsOnly(e.target.checked)} />
            Only jobs that fit my budget
          </label>
          {badges.length ? (
            <label className="jb-toggle">
              <input type="checkbox" checked={badgeOnly} onChange={(e) => setBadgeOnly(e.target.checked)} />
              Matches my badge
            </label>
          ) : null}
        </section>

        {!loading && !error ? (
          <p className="jb-count" aria-live="polite">
            {counts.fits} of {counts.total} {tab} fit your budget{home ? "" : " (set your city for a full check)"} · showing {shown.length}
          </p>
        ) : null}
        {error ? <p className="jb-error">Couldn't load jobs. Check your connection and refresh.</p> : null}

        {loading ? (
          <ul className="jb-list" aria-busy="true" aria-label="Loading jobs">
            {[0, 1, 2, 3].map((key) => <li key={key} className="jb-card jb-skeleton" />)}
          </ul>
        ) : shown.length ? (
          <ul className="jb-list">
            {shown.map((job) => <JobCard key={job.id} job={job} byId={byId} badges={badges} />)}
          </ul>
        ) : !error ? (
          <div className="jb-empty">
            <p>No {tab} match these filters.</p>
            <button type="button" className="jb-btn jb-btn--primary" onClick={() => { setQ(""); setMode("all"); setFitsOnly(false); setBadgeOnly(false); }}>Clear filters</button>
          </div>
        ) : null}

        <p className="jb-footnote">
          All money figures are estimates. <Link to="/cost-of-living">Compare city costs</Link>
        </p>
      </div>
    </main>
  );
}
