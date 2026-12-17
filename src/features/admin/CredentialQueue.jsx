import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { getIdTokenResult } from "firebase/auth";
import { getDownloadURL, ref } from "firebase/storage";
import { Check, ExternalLink, FileText, X } from "lucide-react";
import { storage } from "../../firebase/firebase";
import { useToast } from "../../components/ui";
import { readPendingClaims, reviewClaim, useAuthUser } from "../pathway/api";
import "../pathway/pathway.css";

function useIsAdmin(user) {
  const [state, setState] = useState({ checked: false, admin: false });
  useEffect(() => {
    if (!user) {
      setState({ checked: true, admin: false });
      return;
    }
    getIdTokenResult(user)
      .then((token) => setState({ checked: true, admin: token.claims.admin === true }))
      .catch(() => setState({ checked: true, admin: false }));
  }, [user]);
  return state;
}

function ProofLink({ path, name }) {
  const [busy, setBusy] = useState(false);
  if (!path) return <span className="pw-muted">No file</span>;
  const open = async () => {
    setBusy(true);
    try {
      window.open(await getDownloadURL(ref(storage, path)), "_blank", "noopener");
    } finally {
      setBusy(false);
    }
  };
  return (
    <button type="button" className="pw-btn pw-btn--secondary pw-btn--sm" onClick={open} disabled={busy}>
      <FileText size={16} strokeWidth={1.75} aria-hidden="true" /> {name || "Proof"}
    </button>
  );
}

function ClaimRow({ claim, reviewerUid, onDone }) {
  const toast = useToast();
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");

  const act = async (approve) => {
    if (!approve && reason.trim().length < 4) {
      setError("Give the learner a reason so they know what to fix.");
      return;
    }
    setError("");
    setBusy(approve ? "approve" : "reject");
    try {
      await reviewClaim(claim, { approve, reason, reviewerUid });
      toast?.push(`${claim.courseName}: ${approve ? "approved" : "rejected"}.`);
      onDone();
    } catch {
      setError("Couldn't save the review. Check that your admin claim is active and try again.");
    } finally {
      setBusy("");
    }
  };

  return (
    <tr>
      <td>
        <strong>{claim.learnerName || claim.learnerEmail || claim.uid}</strong>
        <div className="pw-muted">{claim.learnerEmail}</div>
      </td>
      <td>
        {claim.courseName}
        <div className="pw-muted">{claim.specName}</div>
      </td>
      <td>
        {claim.institution}
        <div className="pw-muted">ID: {claim.credentialId}</div>
      </td>
      <td>
        <div className="pw-step-actions">
          <ProofLink path={claim.proofPath} name={claim.proofName} />
          {claim.url ? (
            <a className="pw-btn pw-btn--secondary pw-btn--sm" href={claim.url} target="_blank" rel="noopener noreferrer">
              <ExternalLink size={16} strokeWidth={1.75} aria-hidden="true" /> Link
            </a>
          ) : null}
        </div>
      </td>
      <td>{new Date(claim.createdAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}</td>
      <td>
        <label className="sr-only" htmlFor={`reason-${claim.id}`}>Reason if rejecting</label>
        <input id={`reason-${claim.id}`} className="pw-input" placeholder="Reason if rejecting" value={reason} onChange={(event) => setReason(event.target.value)} />
        {error ? <span className="pw-error">{error}</span> : null}
        <div className="pw-step-actions pw-stack-sm">
          <button type="button" className="pw-btn pw-btn--primary pw-btn--sm" onClick={() => act(true)} disabled={Boolean(busy)}>
            <Check size={16} strokeWidth={1.75} aria-hidden="true" /> {busy === "approve" ? "Saving…" : "Approve"}
          </button>
          <button type="button" className="pw-btn pw-btn--secondary pw-btn--sm" onClick={() => act(false)} disabled={Boolean(busy)}>
            <X size={16} strokeWidth={1.75} aria-hidden="true" /> {busy === "reject" ? "Saving…" : "Reject"}
          </button>
        </div>
      </td>
    </tr>
  );
}

/** /admin/credentials — dense, neutral, table-first (DESIGN_PRINCIPLES §8 Recruiter / Admin). */
export default function CredentialQueue() {
  const { user, loading } = useAuthUser();
  const { checked, admin } = useIsAdmin(user);
  const client = useQueryClient();
  const claims = useQuery({ queryKey: ["admin", "claims"], queryFn: readPendingClaims, enabled: admin });

  if (loading || !checked) {
    return <main className="pw-page" aria-busy="true"><div className="pw-wrap"><p className="pw-muted">Checking access…</p></div></main>;
  }
  if (!admin) {
    return (
      <main className="pw-page">
        <div className="pw-narrow pw-card">
          <h1>Admins only</h1>
          <p className="pw-muted">This queue is for the team that verifies credentials. Ask a project admin to run <code>scripts/admin.mjs</code> for your account.</p>
          <Link className="pw-btn pw-btn--secondary" to="/">Go home</Link>
        </div>
      </main>
    );
  }

  const rows = claims.data || [];
  return (
    <main className="pw-page">
      <div className="pw-wrap">
        <p className="pw-overline pw-muted">Admin</p>
        <h1 className="admin-title">Credential review</h1>
        <p className="pw-muted">Check the credential against the proof, then approve to credit the course or reject with a reason. The learner is notified either way.</p>
        <section className="pw-card admin-table-wrap">
          {claims.isLoading ? <p className="pw-muted">Loading claims…</p> : null}
          {claims.isError ? <p className="pw-error">Couldn't load claims. Check your connection and refresh.</p> : null}
          {!claims.isLoading && !rows.length ? <p className="pw-muted">No credentials waiting. You're all caught up.</p> : null}
          {rows.length ? (
            <table className="admin-table">
              <caption className="sr-only">Pending credential claims, oldest first</caption>
              <thead>
                <tr>
                  <th scope="col">Learner</th>
                  <th scope="col">Course</th>
                  <th scope="col">Credential</th>
                  <th scope="col">Evidence</th>
                  <th scope="col">Sent</th>
                  <th scope="col">Decision</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((claim) => (
                  <ClaimRow key={claim.id} claim={claim} reviewerUid={user.uid} onDone={() => client.invalidateQueries({ queryKey: ["admin", "claims"] })} />
                ))}
              </tbody>
            </table>
          ) : null}
        </section>
      </div>
    </main>
  );
}
