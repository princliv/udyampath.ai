import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import Confetti from "react-confetti";
import { useReducedMotion } from "framer-motion";
import { Award, CheckCircle2, ChevronDown, Clock, XCircle } from "lucide-react";

const HOUR = 3600 * 1000;

function remaining(ms) {
  if (ms <= 0) return "Deadline passed";
  const hours = Math.floor(ms / HOUR);
  const minutes = Math.floor((ms % HOUR) / 60000);
  if (hours >= 24) return `Due in ${Math.floor(hours / 24)} d ${hours % 24} h`;
  if (hours >= 1) return `Due in ${hours} h ${minutes} min`;
  return `Due in ${minutes} min`;
}

/** DESIGN_PRINCIPLES §7: neutral > 24h, warning < 24h, danger < 2h; screen readers hear thresholds only. */
export function DeadlineTimer({ dueAt, clockOffset = 0 }) {
  const [now, setNow] = useState(() => Date.now() + clockOffset);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now() + clockOffset), 30_000);
    return () => clearInterval(timer);
  }, [clockOffset]);
  const left = dueAt - now;
  const tone = left < 2 * HOUR ? "danger" : left < 24 * HOUR ? "warning" : "neutral";
  const announced = useRef("");
  const [message, setMessage] = useState("");
  useEffect(() => {
    if (tone !== "neutral" && announced.current !== tone) {
      announced.current = tone;
      setMessage(tone === "danger" ? "Less than 2 hours left on this task." : "Less than 24 hours left on this task.");
    }
  }, [tone]);
  const absolute = new Date(dueAt).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
  return (
    <p className={`sm-timer sm-timer--${tone}`}>
      <Clock size={16} strokeWidth={1.75} aria-hidden="true" />
      <span>{remaining(left)} · {absolute}</span>
      <span className="sr-only" aria-live="polite">{message}</span>
    </p>
  );
}

/** DESIGN_PRINCIPLES §7 FeedbackList: each failed check → why → "Revise: <lesson>". Passed checks collapsed. */
export function FeedbackList({ grade }) {
  if (!grade) return null;
  return (
    <div className="sm-feedback">
      <p className="sm-score">
        Score {grade.score}% · pass mark 80%
      </p>
      <ul className="sm-fail-list">
        {grade.failedChecks.map((item) => (
          <li key={item.checkId}>
            <XCircle size={18} strokeWidth={1.75} aria-hidden="true" className="sm-icon-bad" />
            <div>
              <strong>{item.label}</strong>
              <p>{item.message}</p>
              {item.moduleRef ? (
                <Link className="sm-revise" to={`/specializations/${item.moduleRef.specId}`}>
                  Revise: {item.moduleRef.label}
                </Link>
              ) : null}
            </div>
          </li>
        ))}
      </ul>
      {grade.passedChecks?.length ? (
        <details className="sm-passed">
          <summary>
            <ChevronDown size={16} strokeWidth={1.75} aria-hidden="true" /> {grade.passedChecks.length} check{grade.passedChecks.length === 1 ? "" : "s"} passed
          </summary>
          <ul>
            {grade.passedChecks.map((item) => (
              <li key={item.checkId}>
                <CheckCircle2 size={16} strokeWidth={1.75} aria-hidden="true" className="sm-icon-good" /> {item.label}
              </li>
            ))}
          </ul>
        </details>
      ) : null}
    </div>
  );
}

/** Celebration overlay: one of the few places glass is allowed (DESIGN_PRINCIPLES §4.1). */
export function BadgeMoment({ badgeId, field, onClose }) {
  const reduce = useReducedMotion();
  const closeRef = useRef(null);
  useEffect(() => {
    closeRef.current?.focus();
    const onKey = (event) => event.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div className="sm-overlay" role="dialog" aria-modal="true" aria-labelledby="badge-title">
      {reduce ? null : <Confetti recycle={false} numberOfPieces={180} />}
      <article className="sm-overlay-card">
        <div className="sm-medal" aria-hidden="true"><Award size={40} strokeWidth={1.75} /></div>
        <h2 id="badge-title">You're job-ready in {field}</h2>
        <p>Your Job-Ready Badge is issued. Recruiters can check it from your applications.</p>
        <div className="sm-actions">
          <Link className="sm-btn sm-btn--primary" to={`/verify/badge/${badgeId}`}>View badge</Link>
          <Link className="sm-btn sm-btn--secondary" to="/jobs">Find jobs</Link>
          <button ref={closeRef} type="button" className="sm-btn sm-btn--ghost" onClick={onClose}>Close</button>
        </div>
      </article>
    </div>
  );
}
