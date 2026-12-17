import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { collection, getDocs, query, where } from "firebase/firestore";
import { ArrowRight, Sparkles } from "lucide-react";
import { firestore } from "../../firebase/firebase";
import { loadSpecializations, useAuthUser } from "./api";
import { buildPathway, certificateEligibility, nextStep, weeksSaved } from "./pathway";
import "./pathway.css";

async function own(name, uid) {
  const snap = await getDocs(query(collection(firestore, name), where("uid", "==", uid)));
  return snap.docs.map((item) => item.data());
}

async function readMyPathways(uid) {
  const [plans, specs, credits, claims, enrollments] = await Promise.all([
    own("pathwayPlans", uid),
    loadSpecializations(),
    own("pathwayCredits", uid),
    own("credentialClaims", uid),
    own("enrollments", uid),
  ]);
  return plans
    .map((plan) => {
      const spec = specs.find((item) => item.slug === plan.specId);
      if (!spec) return null;
      const items = buildPathway(spec, { plan, credits, claims, enrollments });
      return { spec, items, eligibility: certificateEligibility(items), saved: weeksSaved(items), next: nextStep(items), updatedAt: plan.updatedAt || 0 };
    })
    .filter(Boolean)
    .sort((a, b) => b.updatedAt - a.updatedAt);
}

const NEXT_TEXT = {
  continue: (course) => `Continue ${course.name}`,
  start: (course) => `Next: ${course.name}`,
  wait: (course) => `Waiting on review for ${course.name}`,
  certificate: () => "Every course is done. Issue your certificate.",
};

/** "Always show the path" (DESIGN_PRINCIPLES §1.2): the learner's hybrid pathways on My learning. */
export default function MyPathways() {
  const { user } = useAuthUser();
  const pathways = useQuery({ queryKey: ["my-pathways", user?.uid], queryFn: () => readMyPathways(user.uid), enabled: Boolean(user) });

  if (!user || pathways.isLoading || pathways.isError || !pathways.data?.length) return null;

  return (
    <section className="pw-mine" aria-labelledby="pw-mine-title">
      <h2 id="pw-mine-title">Your hybrid pathways</h2>
      <ul className="pw-mine-list">
        {pathways.data.map(({ spec, eligibility, saved, next }) => (
          <li key={spec.slug} className="pw-card pw-mine-card">
            <p className="pw-overline pw-overline--accent">Specialization</p>
            <h3>{spec.name}</h3>
            <div className="pw-progress" role="progressbar" aria-valuenow={Math.round((eligibility.doneCount / Math.max(eligibility.total, 1)) * 100)} aria-valuemin={0} aria-valuemax={100} aria-label={`${spec.name} progress`}>
              <span style={{ width: `${(eligibility.doneCount / Math.max(eligibility.total, 1)) * 100}%` }} />
            </div>
            <p className="pw-muted">
              {eligibility.doneCount} of {eligibility.total} courses done
              {eligibility.creditedCount ? ` · ${eligibility.creditedCount} credited` : ""}
            </p>
            {saved > 0 ? (
              <p className="pw-chip pw-chip--done">
                <Sparkles size={14} strokeWidth={1.75} aria-hidden="true" /> ~{saved} weeks saved
              </p>
            ) : null}
            <Link className="pw-mine-next" to={`/specializations/${spec.slug}`}>
              {NEXT_TEXT[next.kind]?.(next.course) || "Open pathway"} <ArrowRight size={16} strokeWidth={1.75} aria-hidden="true" />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
