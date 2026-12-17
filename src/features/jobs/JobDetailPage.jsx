import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { doc, getDoc, setDoc } from "firebase/firestore";
import { ref, uploadBytes } from "firebase/storage";
import { AlertTriangle, ArrowLeft, CheckCircle2, MapPin } from "lucide-react";
import { firestore, storage } from "../../firebase/firebase";
import { Dialog, useToast } from "../../components/ui";
import { formatMoney } from "../../lib/money";
import { useAuthUser } from "../pathway/api";
import { AffordabilityChip, AffordabilityPanel, salaryLabel } from "./Affordability";
import { badgeMatch, cityNames, useClassifiedJobs, useMyBadges, usePreferences } from "./data";
import { formatDate } from "./JobsPage";
import "./jobs.css";

const FITS = new Set(["remote", "same_city", "recommended"]);
const MAX_RESUME = 5 * 1024 * 1024;

export function applicationId(uid, jobId) {
  return `${uid}_${jobId}`;
}

function ApplyForm({ job, user, badges, onDone }) {
  const toast = useToast();
  const [note, setNote] = useState("");
  const [file, setFile] = useState(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    if (file && file.type !== "application/pdf") return setError("Upload your resume as a PDF.");
    if (file && file.size > MAX_RESUME) return setError("The resume is larger than 5 MB.");
    setError("");
    setSaving(true);
    try {
      let resumePath = "";
      if (file) {
        resumePath = `users/${user.uid}/resumes/${job.id}-${Date.now()}.pdf`;
        await uploadBytes(ref(storage, resumePath), file, { contentType: "application/pdf" });
      }
      await setDoc(doc(firestore, "applications", applicationId(user.uid, job.id)), {
        jobId: job.id,
        jobTitle: job.title,
        company: job.company.name,
        uid: user.uid,
        applicantName: user.displayName || "",
        applicantEmail: user.email || "",
        recruiterId: job.recruiterId || "",
        resumePath,
        note: note.trim().slice(0, 1000),
        // Every badge goes with the application; recruiters filter by them (PLAN §3.3).
        badgeIds: badges.map((badge) => badge.id).slice(0, 10),
        fitAtApply: { kind: job.fit.kind, surplus: Number.isFinite(job.fit.surplus) ? Math.round(job.fit.surplus) : null },
        status: "submitted",
        createdAt: Date.now(),
      });
      toast?.push(`Applied to ${job.title} at ${job.company.name}.`);
      onDone();
    } catch {
      setError("Couldn't send your application. Check your connection and try again.");
    } finally {
      setSaving(false);
    }
    return undefined;
  };

  return (
    <form className="jb-apply" onSubmit={submit} noValidate>
      <div className="jb-field">
        <label htmlFor="apply-resume">Resume (PDF, up to 5 MB)</label>
        <input id="apply-resume" type="file" accept="application/pdf" className="jb-input" onChange={(e) => setFile(e.target.files?.[0] || null)} />
      </div>
      <div className="jb-field">
        <label htmlFor="apply-note">Why you're a good fit (optional)</label>
        <textarea id="apply-note" className="jb-input jb-textarea" rows={4} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} />
      </div>
      {error ? <p className="jb-error" role="alert">{error}</p> : null}
      <button type="submit" className="jb-btn jb-btn--primary" disabled={saving}>{saving ? "Sending…" : "Send application"}</button>
    </form>
  );
}

/** /jobs/:id — job detail, "why this fits", low-affordability alert before applying (PLAN §3.4). */
export default function JobDetailPage() {
  const { id } = useParams();
  const [prefs] = usePreferences();
  const { jobs, byId, loading, error } = useClassifiedJobs(prefs);
  const { user } = useAuthUser();
  const { data: badges = [] } = useMyBadges();
  const job = jobs.find((item) => item.id === id);
  const [warnOpen, setWarnOpen] = useState(false);
  const [applying, setApplying] = useState(false);
  const [applied, setApplied] = useState(false);

  useEffect(() => {
    if (!user || !job) return;
    getDoc(doc(firestore, "applications", applicationId(user.uid, job.id)))
      .then((snap) => setApplied(snap.exists()))
      .catch(() => {});
  }, [user, job]);

  const alternatives = useMemo(() => {
    if (!job) return [];
    const skills = new Set(job.skills.map((skill) => skill.toLowerCase()));
    return jobs
      .filter((other) => other.id !== job.id && other.kind === job.kind && FITS.has(other.fit.kind))
      .map((other) => ({ other, overlap: other.skills.filter((skill) => skills.has(skill.toLowerCase())).length }))
      .sort((a, b) => b.overlap - a.overlap)
      .slice(0, 3)
      .map((item) => item.other);
  }, [jobs, job]);

  if (loading) return <main className="jb-page" aria-busy="true"><div className="jb-wrap"><div className="jb-card jb-skeleton" /></div></main>;
  if (error || !job) {
    return (
      <main className="jb-page">
        <div className="jb-wrap jb-narrow">
          <h1>{error ? "Couldn't load this job" : "This job isn't listed any more"}</h1>
          <Link className="jb-btn jb-btn--secondary" to="/jobs">See all jobs</Link>
        </div>
      </main>
    );
  }

  const startApply = () => {
    if (!user) return;
    if (job.fit.kind === "not_recommended") setWarnOpen(true);
    else setApplying(true);
  };

  return (
    <main className="jb-page">
      <div className="jb-wrap jb-detail">
        <Link className="jb-back" to="/jobs"><ArrowLeft size={16} strokeWidth={1.75} aria-hidden="true" /> All jobs</Link>
        <article className="jb-detail-main">
          <div className="jb-card-head">
            <span className="jb-logo jb-logo--lg" aria-hidden="true">{job.company.monogram}</span>
            <div>
              <h1 className="jb-title">{job.title}</h1>
              <p className="jb-muted">{job.company.name}</p>
            </div>
          </div>
          <p className="jb-meta">
            <span><MapPin size={14} strokeWidth={1.75} aria-hidden="true" /> {cityNames(job, byId)}</span>
            <span className="jb-tag">{{ onsite: "On-site", hybrid: "Hybrid", remote: "Remote" }[job.mode]}</span>
            <span className="jb-tag">{job.experience}</span>
          </p>
          <p className="jb-salary">{salaryLabel(job.salary)}</p>

          <section className="jb-section" aria-labelledby="fit-title">
            <h2 id="fit-title">Why this {FITS.has(job.fit.kind) ? "fits" : job.fit.kind === "unknown" ? "can't be checked yet" : "may not fit"}</h2>
            <AffordabilityChip fit={job.fit} />
            <AffordabilityPanel fit={job.fit} city={byId[job.fit.cityId]} />
          </section>

          <section className="jb-section">
            <h2>What you'll do</h2>
            <ul className="jb-bullets">{job.responsibilities.map((item) => <li key={item}>{item}</li>)}</ul>
          </section>
          <section className="jb-section">
            <h2>Skills</h2>
            <p className="jb-meta">{job.skills.map((skill) => <span key={skill} className="jb-tag">{skill}</span>)}</p>
            {badgeMatch(job, badges).length ? (
              <p className="jb-chip jb-chip--gold">Your {badgeMatch(job, badges).join(", ")} Job-Ready badge matches this role and is sent with your application.</p>
            ) : job.preferredBadgeFields.length ? (
              <p className="jb-muted">A Job-Ready badge in {job.preferredBadgeFields.join(", ")} puts you ahead of other applicants. <Link to="/simulator">Try the simulator</Link></p>
            ) : null}
          </section>
        </article>

        <aside className="jb-detail-side">
          <div className="jb-card jb-sticky">
            <p className="jb-salary">{salaryLabel(job.salary)}</p>
            <p className="jb-muted">Apply by {formatDate(job.applyBy)}</p>
            {applied ? (
              <p className="jb-chip jb-chip--good"><CheckCircle2 size={14} strokeWidth={1.75} aria-hidden="true" /> Application sent</p>
            ) : !user ? (
              <Link className="jb-btn jb-btn--primary" to="/login">Sign in to apply</Link>
            ) : applying ? (
              <ApplyForm job={job} user={user} badges={badges} onDone={() => { setApplying(false); setApplied(true); }} />
            ) : (
              <button type="button" className="jb-btn jb-btn--primary" onClick={startApply}>Apply now</button>
            )}
          </div>
        </aside>
      </div>

      <Dialog
        open={warnOpen}
        onOpenChange={setWarnOpen}
        title="This job may not cover your costs"
        description={`Estimated in-hand pay is about ${formatMoney(Math.abs(job.fit.surplus || 0))} short each month in ${job.fit.cityName || "this city"}, after your savings target.`}
      >
        {job.fit.expense ? (
          <p className="jb-muted">
            Biggest costs: rent {formatMoney(job.fit.expense.categories.rent)}, food {formatMoney(job.fit.expense.categories.food)}. A shared flat or a lower savings target changes this.
          </p>
        ) : null}
        {alternatives.length ? (
          <>
            <h3 className="jb-dialog-sub">Roles that fit your budget</h3>
            <ul className="jb-alt">
              {alternatives.map((other) => (
                <li key={other.id}>
                  <Link to={`/jobs/${other.id}`} onClick={() => setWarnOpen(false)}>{other.title}</Link>
                  <span className="jb-muted"> · {other.company.name}</span>
                </li>
              ))}
            </ul>
          </>
        ) : null}
        <div className="jb-dialog-actions">
          <button type="button" className="jb-btn jb-btn--secondary" onClick={() => setWarnOpen(false)}>Go back</button>
          <button type="button" className="jb-btn jb-btn--primary" onClick={() => { setWarnOpen(false); setApplying(true); }}>
            <AlertTriangle size={16} strokeWidth={1.75} aria-hidden="true" /> Apply anyway
          </button>
        </div>
      </Dialog>
    </main>
  );
}
