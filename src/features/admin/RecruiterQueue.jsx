import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { collection, doc, getDocs, query, setDoc, where } from "firebase/firestore";
import { httpsCallable } from "firebase/functions";
import { Check, X } from "lucide-react";
import { firestore, functions } from "../../firebase/firebase";
import { useToast } from "../../components/ui";
import { useAuthUser } from "../pathway/api";
import { useIsAdmin } from "./useIsAdmin";
import AdminNav from "./AdminNav";
import "../pathway/pathway.css";

async function readRequests() {
  const snap = await getDocs(query(collection(firestore, "users"), where("recruiterRequested", "==", true)));
  return snap.docs
    .map((item) => ({ id: item.id, ...item.data() }))
    .filter((user) => user.recruiterStatus !== "approved");
}

/** /admin/recruiters — approve recruiter signups so they can post (PLAN §6 roles, Phase 8 admin). */
export default function RecruiterQueue() {
  const { user, loading } = useAuthUser();
  const { checked, admin } = useIsAdmin(user);
  const client = useQueryClient();
  const toast = useToast();
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const requests = useQuery({ queryKey: ["admin", "recruiters"], queryFn: readRequests, enabled: admin });

  if (loading || !checked) return <main className="pw-page" aria-busy="true"><div className="pw-wrap"><p className="pw-muted">Checking access…</p></div></main>;
  if (!admin) {
    return (
      <main className="pw-page">
        <div className="pw-narrow pw-card">
          <h1>Admins only</h1>
          <Link className="pw-btn pw-btn--secondary" to="/">Go home</Link>
        </div>
      </main>
    );
  }

  const approve = async (row) => {
    setBusy(row.id);
    setError("");
    try {
      // The function sets the custom claim server-side; clients can never grant themselves a role.
      await httpsCallable(functions, "approveRecruiter")({ uid: row.id });
      toast?.push(`${row.displayName || row.email} can now post jobs. They need to sign in again to pick up the new role.`);
      client.invalidateQueries({ queryKey: ["admin", "recruiters"] });
    } catch (err) {
      setError(err?.code === "functions/unavailable" || err?.code === "functions/internal" ? "The approval service isn't reachable. Start the Functions emulator or deploy functions." : err?.message || "Couldn't approve.");
    } finally {
      setBusy("");
    }
  };

  const decline = async (row) => {
    setBusy(row.id);
    setError("");
    try {
      await setDoc(doc(firestore, "users", row.id), { recruiterRequested: false, recruiterDeclinedAt: Date.now() }, { merge: true });
      client.invalidateQueries({ queryKey: ["admin", "recruiters"] });
    } catch {
      setError("Couldn't save. Check that your admin claim is active.");
    } finally {
      setBusy("");
    }
  };

  const rows = requests.data || [];
  return (
    <main className="pw-page">
      <div className="pw-wrap">
        <AdminNav />
        <h1 className="admin-title">Recruiter requests</h1>
        <p className="pw-muted">Recruiter accounts can't post jobs or events until they're approved here.</p>
        <section className="pw-card admin-table-wrap">
          {error ? <p className="pw-error" role="alert">{error}</p> : null}
          {requests.isLoading ? <p className="pw-muted">Loading requests…</p> : null}
          {requests.isError ? <p className="pw-error">Couldn't load requests. Refresh to try again.</p> : null}
          {!requests.isLoading && !rows.length ? <p className="pw-muted">No recruiter requests waiting.</p> : null}
          {rows.length ? (
            <table className="admin-table">
              <caption className="sr-only">Recruiter accounts waiting for approval</caption>
              <thead>
                <tr><th scope="col">Name</th><th scope="col">Email</th><th scope="col">Phone</th><th scope="col">Decision</th></tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.id}>
                    <td><strong>{row.displayName || "—"}</strong></td>
                    <td>{row.email}</td>
                    <td>{row.phone || "—"}</td>
                    <td>
                      <div className="pw-step-actions">
                        <button type="button" className="pw-btn pw-btn--primary pw-btn--sm" onClick={() => approve(row)} disabled={Boolean(busy)}>
                          <Check size={16} strokeWidth={1.75} aria-hidden="true" /> {busy === row.id ? "Saving…" : "Approve"}
                        </button>
                        <button type="button" className="pw-btn pw-btn--secondary pw-btn--sm" onClick={() => decline(row)} disabled={Boolean(busy)}>
                          <X size={16} strokeWidth={1.75} aria-hidden="true" /> Decline
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : null}
        </section>
      </div>
    </main>
  );
}
