import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { AlertCircle, Upload } from "lucide-react";
import { useToast } from "../../components/ui";
import { proofProblem, submitCredentialClaim, usePathway } from "./api";
import { isDone, STATUS } from "./pathway";
import { StatusChip } from "./StatusChip";
import "./pathway.css";

/** /specializations/:slug/credential/:courseKey — institutional knowledge branch of PLAN §3.1. */
export default function CredentialPage() {
  const { slug, courseKey } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const { user, spec, items, loading, notFound, refresh } = usePathway(slug);
  const course = items.find((item) => item.key === courseKey);
  const [form, setForm] = useState({ institution: "", credentialId: "", url: "" });
  const [file, setFile] = useState(null);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  if (!loading && !user) {
    return (
      <main className="pw-page">
        <div className="pw-narrow pw-card">
          <h1>Sign in to submit a credential</h1>
          <Link className="pw-btn pw-btn--primary" to="/login">Sign in</Link>
        </div>
      </main>
    );
  }
  if (loading) {
    return (
      <main className="pw-page" aria-busy="true">
        <div className="pw-narrow pw-card"><p className="pw-muted">Loading…</p></div>
      </main>
    );
  }
  if (notFound || !course) {
    return (
      <main className="pw-page">
        <div className="pw-narrow pw-card">
          <h1>Course not found in this pathway</h1>
          <Link className="pw-btn pw-btn--secondary" to={spec ? `/specializations/${slug}` : "/specializations"}>Back</Link>
        </div>
      </main>
    );
  }

  const blocked = isDone(course.status) || course.status === STATUS.pending;

  const update = (field) => (event) => setForm((current) => ({ ...current, [field]: event.target.value }));

  const validate = () => {
    const next = {};
    if (form.institution.trim().length < 2) next.institution = "Enter the college or university name.";
    if (form.credentialId.trim().length < 2) next.credentialId = "Enter the certificate or roll number printed on your credential.";
    if (form.url.trim() && !/^https?:\/\//i.test(form.url.trim())) next.url = "The link should start with https://";
    const fileIssue = proofProblem(file);
    if (fileIssue) next.file = fileIssue;
    if (!file && !form.url.trim()) next.file = "Upload the certificate or add a verification link, so we can check it.";
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const submit = async (event) => {
    event.preventDefault();
    if (!validate()) return;
    setSaving(true);
    try {
      await submitCredentialClaim({ user, spec, course, ...form, file });
      await refresh();
      toast?.push(`${course.name}: credential sent for review.`);
      navigate(`/specializations/${slug}`);
    } catch {
      setErrors({ form: "Couldn't send your credential. Check your connection and try again." });
    } finally {
      setSaving(false);
    }
  };

  const fieldError = (key) =>
    errors[key] ? (
      <span id={`${key}-error`} className="pw-error">
        <AlertCircle size={16} strokeWidth={1.75} aria-hidden="true" /> {errors[key]}
      </span>
    ) : null;

  return (
    <main className="pw-page">
      <div className="pw-narrow">
        <header className="pw-hero">
          <p className="pw-overline">Credential · {spec.name}</p>
          <h1>{course.name}</h1>
          <p>Studied this at college? Send your credential. Our team checks it, usually within 3 working days.</p>
        </header>

        <section className="pw-card">
          {blocked ? (
            <>
              <StatusChip status={course.status} />
              <p className="pw-muted">There's nothing to submit for this course right now.</p>
              <Link className="pw-btn pw-btn--secondary" to={`/specializations/${slug}`}>Back to the pathway</Link>
            </>
          ) : (
            <form onSubmit={submit} noValidate>
              {course.rejectedReason ? (
                <p className="pw-error" role="status">Your last credential wasn't accepted: {course.rejectedReason}</p>
              ) : null}
              <div className="pw-field">
                <label htmlFor="institution">College or university</label>
                <input id="institution" className="pw-input" value={form.institution} onChange={update("institution")} autoComplete="organization" aria-invalid={Boolean(errors.institution)} aria-describedby={errors.institution ? "institution-error" : undefined} />
                {fieldError("institution")}
              </div>
              <div className="pw-field">
                <label htmlFor="credentialId">Credential ID</label>
                <input id="credentialId" className="pw-input" value={form.credentialId} onChange={update("credentialId")} aria-invalid={Boolean(errors.credentialId)} aria-describedby={errors.credentialId ? "credentialId-error" : "credentialId-help"} />
                <span id="credentialId-help" className="pw-help">The certificate number, or your roll number with the course code.</span>
                {fieldError("credentialId")}
              </div>
              <div className="pw-field">
                <label htmlFor="url">Verification link (optional)</label>
                <input id="url" type="url" className="pw-input" value={form.url} onChange={update("url")} placeholder="https://" aria-invalid={Boolean(errors.url)} aria-describedby={errors.url ? "url-error" : undefined} />
                {fieldError("url")}
              </div>
              <div className="pw-field">
                <label htmlFor="proof">Certificate or marksheet (PDF or image, up to 5 MB)</label>
                <input id="proof" type="file" accept="application/pdf,image/*" className="pw-input" onChange={(event) => setFile(event.target.files?.[0] || null)} aria-describedby={errors.file ? "file-error" : undefined} />
                {fieldError("file")}
              </div>
              {errors.form ? <p className="pw-error" role="alert">{errors.form}</p> : null}
              <div className="pw-actions">
                <Link className="pw-btn pw-btn--secondary" to={`/specializations/${slug}`}>Cancel</Link>
                <button type="submit" className="pw-btn pw-btn--primary" disabled={saving}>
                  <Upload size={16} strokeWidth={1.75} aria-hidden="true" /> {saving ? "Sending…" : "Send for review"}
                </button>
              </div>
            </form>
          )}
        </section>
      </div>
    </main>
  );
}
