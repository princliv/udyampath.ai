import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { animate, motion, useReducedMotion } from "framer-motion";
import { Award, Sparkles } from "lucide-react";
import { usePathway, usePreAssessmentStatus } from "./api";
import { certificateEligibility, creditWording, isDone, nextStep, STATUS, totalWeeks, weeksSaved } from "./pathway";
import { isInstitution, providerById } from "./providers";
import { StatusChip } from "./StatusChip";
import "./pathway.css";

function CountUp({ value }) {
  const reduce = useReducedMotion();
  const [shown, setShown] = useState(reduce ? value : 0);
  const ran = useRef(false);
  useEffect(() => {
    if (reduce || ran.current) {
      setShown(value);
      return undefined;
    }
    ran.current = true;
    const controls = animate(0, value, { duration: 0.9, ease: [0.16, 1, 0.3, 1], onUpdate: (v) => setShown(Math.round(v * 10) / 10) });
    return () => controls.stop();
  }, [value, reduce]);
  return <>{shown}</>;
}

function StepActions({ item, slug, preStatus }) {
  if (isDone(item.status)) return null;
  if (item.status === STATUS.pending) {
    return <p className="pw-step-meta">An admin is checking your credential.</p>;
  }
  const test = preStatus?.[item.key];
  const wantsCredential = isInstitution(item.claimedSource) || Boolean(item.rejectedReason);
  const actions = [];
  if (item.claimedSource && !wantsCredential && test?.available) {
    actions.push(
      test.retakeInMs > 0 ? (
        <span key="wait" className="pw-step-meta">
          Retake in {Math.ceil(test.retakeInMs / 86_400_000)} day(s)
        </span>
      ) : (
        <Link key="test" className="pw-btn pw-btn--primary pw-btn--sm" to={`/specializations/${slug}/assess/${item.key}`}>
          Take the test
        </Link>
      ),
    );
  }
  if (wantsCredential || (item.claimedSource && test && !test.available)) {
    actions.push(
      <Link key="cred" className="pw-btn pw-btn--secondary pw-btn--sm" to={`/specializations/${slug}/credential/${item.key}`}>
        {item.rejectedReason ? "Resubmit credential" : "Submit credential"}
      </Link>,
    );
  }
  return actions.length ? <div className="pw-step-actions">{actions}</div> : null;
}

/** Hybrid pathway block for the specialization page (PLAN §3.1, DESIGN_PRINCIPLES §8). */
export default function PathwayPanel({ slug }) {
  const { user, spec, items, plan, loading, error } = usePathway(slug);
  const claimedKeys = items.filter((item) => item.claimedSource && !isDone(item.status)).map((item) => item.key);
  const { data: preStatus } = usePreAssessmentStatus(user ? claimedKeys : []);
  const reduce = useReducedMotion();

  if (!spec) return null;
  const saved = weeksSaved(items);
  const total = totalWeeks(items);
  const eligibility = certificateEligibility(items);
  const wording = creditWording(items);
  const next = nextStep(items);

  return (
    <section className="pw-card pw-panel" aria-labelledby="pw-title">
      <p className="pw-overline pw-overline--accent">Hybrid pathway</p>
      <h2 id="pw-title">Your path to job-ready</h2>
      <p className="pw-muted pw-summary">
        {eligibility.doneCount} of {eligibility.total} courses done · about {Math.max(total - saved, 0)} weeks left of {total}.
        {wording ? ` ${wording}.` : ""}
      </p>

      {saved > 0 ? (
        <div className="pw-saved" role="status">
          <Sparkles size={20} strokeWidth={1.75} aria-hidden="true" />
          <span>
            You saved about <strong><CountUp value={saved} /></strong> weeks with prior learning.
          </span>
        </div>
      ) : null}

      {error ? <p className="pw-error">Couldn't load your pathway. Check your connection and refresh.</p> : null}

      <ol className="pw-timeline" aria-busy={loading || undefined}>
        {items.map((item) => (
          <motion.li
            key={item.key}
            layout={!reduce}
            className="pw-step"
            data-done={isDone(item.status)}
          >
            <span className="pw-step-num">Course {item.order}</span>
            <h3>{item.name}</h3>
            <span className="pw-step-meta">
              {item.durationWeeks} weeks
              {item.claimedSource ? ` · you said: ${providerById(item.claimedSource)?.name || item.claimedSource}` : ""}
            </span>
            <motion.span
              key={item.status}
              initial={reduce || !isDone(item.status) ? false : { scale: 0.8, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ type: "spring", stiffness: 320, damping: 18 }}
              className="pw-self-start"
            >
              <StatusChip status={item.status} />
            </motion.span>
            {item.rejectedReason ? <span className="pw-step-note">Credential not accepted: {item.rejectedReason}</span> : null}
            {user ? <StepActions item={item} slug={slug} preStatus={preStatus} /> : null}
          </motion.li>
        ))}
      </ol>

      <div className="pw-actions">
        {!user ? (
          <Link className="pw-btn pw-btn--primary" to="/login">Sign in to build your pathway</Link>
        ) : (
          <Link className="pw-btn pw-btn--primary" to={`/specializations/${slug}/plan`}>
            {plan ? "Update what you already know" : "Already know some of this?"}
          </Link>
        )}
        {next.kind === "certificate" ? (
          <span className="pw-chip pw-chip--done pw-self-center">
            <Award size={14} strokeWidth={1.75} aria-hidden="true" /> Every course is done — issue your certificate below
          </span>
        ) : next.course ? (
          <span className="pw-muted pw-self-center">
            Next: {next.kind === "wait" ? `waiting on review for ${next.course.name}` : next.course.name}
          </span>
        ) : null}
      </div>
    </section>
  );
}
