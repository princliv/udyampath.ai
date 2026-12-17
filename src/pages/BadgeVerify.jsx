import { useQuery } from "@tanstack/react-query";
import { Link, useParams } from "react-router-dom";
import { doc, getDoc } from "firebase/firestore";
import { Award, BadgeCheck } from "lucide-react";
import { firestore } from "../firebase/firebase";
import "../features/simulator/simulator.css";

/** /verify/badge/:id — public check for a Job-Ready Badge (PLAN §3.3). */
export default function BadgeVerify() {
  const { id } = useParams();
  const badge = useQuery({
    queryKey: ["badge", id],
    queryFn: async () => {
      const snap = await getDoc(doc(firestore, "badges", id));
      return snap.exists() ? { id: snap.id, ...snap.data() } : null;
    },
    retry: false,
  });

  if (badge.isLoading) return <main className="sm-page" aria-busy="true"><div className="sm-wrap sm-verify sm-card sm-skeleton" /></main>;

  if (badge.isError || !badge.data) {
    return (
      <main className="sm-page">
        <article className="sm-wrap sm-verify sm-card">
          <div className="sm-medal sm-medal--muted" aria-hidden="true"><Award size={36} strokeWidth={1.75} /></div>
          <p className="sm-overline sm-overline--accent">Job-Ready Badge</p>
          <h1>{badge.isError ? "Couldn't check this badge" : "No badge with this ID"}</h1>
          <p className="sm-muted">
            {badge.isError
              ? "Check your connection and try again."
              : <>Badge <code>{id}</code> isn't in the UdyamPath registry. Badges are only issued when a learner passes every task in a simulator track.</>}
          </p>
          <Link className="sm-btn sm-btn--secondary" to="/simulator">About the simulator</Link>
        </article>
      </main>
    );
  }

  const b = badge.data;
  const issued = new Date(b.issuedAt).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" });
  return (
    <main className="sm-page">
      <article className="sm-wrap sm-verify sm-card">
        <div className="sm-medal" aria-hidden="true"><Award size={40} strokeWidth={1.75} /></div>
        <p className="sm-chip sm-chip--good sm-center"><BadgeCheck size={14} strokeWidth={1.75} aria-hidden="true" /> Verified by UdyamPath</p>
        <h1>{b.recipientName}</h1>
        <p className="sm-verify-field">Job-Ready · {b.field} · {b.level}</p>
        <p className="sm-muted">Completed the {b.title} simulator at {b.company} (a fictional company) on {issued}.</p>
        {b.evidence?.length ? (
          <table className="sm-table sm-evidence">
            <caption>Evidence: task scores</caption>
            <thead><tr><th scope="col">Task</th><th scope="col">Score</th></tr></thead>
            <tbody>
              {b.evidence.map((item) => (
                <tr key={item.taskId}><td>{item.title || item.taskId.replace(/-/g, " ")}</td><td>{item.score}%</td></tr>
              ))}
            </tbody>
          </table>
        ) : null}
        <p className="sm-muted sm-small">Badge ID: {b.id}</p>
      </article>
    </main>
  );
}
