import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { collection, doc, getDoc, getDocs, query, setDoc, where } from "firebase/firestore";
import { Award, TrendingDown, TrendingUp } from "lucide-react";
import { firestore } from "../../firebase/firebase";
import { formatMoney } from "../../lib/money";
import { useAuthUser } from "../pathway/api";
import "./recruiter.css";

export const STATUSES = ["submitted", "viewed", "shortlisted", "rejected", "hired"];
const LABEL = { submitted: "Submitted", viewed: "Viewed", shortlisted: "Shortlisted", rejected: "Rejected", hired: "Hired" };

async function readPipeline(uid) {
  const snap = await getDocs(query(collection(firestore, "applications"), where("recruiterId", "==", uid)));
  const rows = snap.docs.map((item) => ({ id: item.id, ...item.data() })).sort((a, b) => b.createdAt - a.createdAt);
  const badgeIds = [...new Set(rows.flatMap((row) => row.badgeIds || []))];
  const badges = Object.fromEntries(
    (await Promise.all(badgeIds.map((id) => getDoc(doc(firestore, "badges", id)).catch(() => null))))
      .filter((item) => item?.exists())
      .map((item) => [item.id, { id: item.id, ...item.data() }]),
  );
  return rows.map((row) => ({ ...row, badges: (row.badgeIds || []).map((id) => badges[id]).filter(Boolean) }));
}

/**
 * Applications to this recruiter's /jobs postings (PLAN §4.8, Phase 8): badge filter and status pipeline.
 * Dense and table-first (DESIGN_PRINCIPLES §8 Recruiter).
 */
export default function ApplicantPipeline() {
  const { user } = useAuthUser();
  const client = useQueryClient();
  const [badgeOnly, setBadgeOnly] = useState(false);
  const [status, setStatus] = useState("all");
  const [error, setError] = useState("");
  const pipeline = useQuery({ queryKey: ["pipeline", user?.uid], queryFn: () => readPipeline(user.uid), enabled: Boolean(user) });

  const rows = useMemo(
    () => (pipeline.data || []).filter((row) => (!badgeOnly || row.badges.length) && (status === "all" || row.status === status)),
    [pipeline.data, badgeOnly, status],
  );

  const move = async (row, next) => {
    setError("");
    try {
      await setDoc(doc(firestore, "applications", row.id), { status: next, updatedAt: Date.now() }, { merge: true });
      client.setQueryData(["pipeline", user.uid], (current) => current.map((item) => (item.id === row.id ? { ...item, status: next } : item)));
    } catch {
      setError("Couldn't update the status. Check your connection and try again.");
    }
  };

  if (!user) return null;
  const total = pipeline.data?.length || 0;
  const withBadge = (pipeline.data || []).filter((row) => row.badges.length).length;

  return (
    <section className="rc-pipeline" aria-labelledby="rc-pipeline-title">
      <div className="rc-head">
        <div>
          <h2 id="rc-pipeline-title">Applicant pipeline</h2>
          <p className="rc-muted">{total} application{total === 1 ? "" : "s"} from the jobs board · {withBadge} with a Job-Ready badge</p>
        </div>
        <div className="rc-filters">
          <label className="rc-toggle">
            <input type="checkbox" checked={badgeOnly} onChange={(e) => setBadgeOnly(e.target.checked)} /> Badge holders only
          </label>
          <label className="rc-field">
            <span>Status</span>
            <select value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="all">All</option>
              {STATUSES.map((value) => <option key={value} value={value}>{LABEL[value]}</option>)}
            </select>
          </label>
        </div>
      </div>
      {error ? <p className="rc-error" role="alert">{error}</p> : null}
      {pipeline.isLoading ? <p className="rc-muted">Loading applications…</p> : null}
      {pipeline.isError ? <p className="rc-error">Couldn't load applications. Refresh to try again.</p> : null}
      {!pipeline.isLoading && !rows.length ? (
        <p className="rc-muted">{total ? "No applications match these filters." : "No applications yet. Jobs you post with an office city and salary period appear on the jobs board with an affordability check."}</p>
      ) : null}
      {rows.length ? (
        <div className="rc-table-wrap">
          <table className="rc-table">
            <caption className="sr-only">Applications, newest first</caption>
            <thead>
              <tr>
                <th scope="col">Applicant</th>
                <th scope="col">Role</th>
                <th scope="col">Badges</th>
                <th scope="col">Pay fit when applying</th>
                <th scope="col">Applied</th>
                <th scope="col">Status</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id}>
                  <td>
                    <strong>{row.applicantName || row.applicantEmail}</strong>
                    <div className="rc-muted">{row.applicantEmail}</div>
                    {row.note ? <div className="rc-note">“{row.note}”</div> : null}
                    {row.resumePath ? <div className="rc-muted">Resume attached</div> : null}
                  </td>
                  <td>{row.jobTitle}<div className="rc-muted">{row.company}</div></td>
                  <td>
                    {row.badges.length ? (
                      row.badges.map((badge) => (
                        <Link key={badge.id} className="rc-badge" to={`/verify/badge/${badge.id}`}>
                          <Award size={14} strokeWidth={1.75} aria-hidden="true" /> {badge.field}
                        </Link>
                      ))
                    ) : <span className="rc-muted">None</span>}
                  </td>
                  <td>
                    {row.fitAtApply?.kind === "recommended" ? (
                      <span className="rc-fit rc-fit--good"><TrendingUp size={14} strokeWidth={1.75} aria-hidden="true" /> Fits · +{formatMoney(row.fitAtApply.surplus || 0)}</span>
                    ) : row.fitAtApply?.kind === "not_recommended" ? (
                      <span className="rc-fit rc-fit--bad"><TrendingDown size={14} strokeWidth={1.75} aria-hidden="true" /> Short · −{formatMoney(Math.abs(row.fitAtApply.surplus || 0))}</span>
                    ) : (
                      <span className="rc-muted">{{ remote: "Remote", same_city: "Lives in the city" }[row.fitAtApply?.kind] || "Unknown"}</span>
                    )}
                  </td>
                  <td>{new Date(row.createdAt).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}</td>
                  <td>
                    <label className="sr-only" htmlFor={`st-${row.id}`}>Status for {row.applicantName || row.applicantEmail}</label>
                    <select id={`st-${row.id}`} value={row.status} onChange={(e) => move(row, e.target.value)}>
                      {STATUSES.map((value) => <option key={value} value={value} disabled={value === "submitted"}>{LABEL[value]}</option>)}
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </section>
  );
}
