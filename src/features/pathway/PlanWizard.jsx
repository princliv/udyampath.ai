import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { AlertCircle, ArrowLeft, ArrowRight, BadgeCheck, ScrollText } from "lucide-react";
import { useToast } from "../../components/ui";
import { savePlan, usePathway, usePreAssessmentStatus } from "./api";
import { isDone, STATUS } from "./pathway";
import { isInstitution, PROVIDERS, providerById } from "./providers";
import { StatusChip } from "./StatusChip";
import "./pathway.css";

const STEPS = ["Prior knowledge", "Courses", "Where you learned", "Next steps"];

function StepFrame({ step, children }) {
  const reduce = useReducedMotion();
  return (
    <motion.div
      key={step}
      initial={reduce ? { opacity: 0 } : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.2, ease: [0.2, 0, 0, 1] }}
    >
      {children}
    </motion.div>
  );
}

/** /specializations/:slug/plan — one question per step (DESIGN_PRINCIPLES §8). */
export default function PlanWizard() {
  const { slug } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const { user, spec, items, plan, loading, notFound, refresh } = usePathway(slug);
  const [step, setStep] = useState(0);
  const [hasPrior, setHasPrior] = useState(null);
  const [known, setKnown] = useState({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const open = useMemo(() => items.filter((item) => !isDone(item.status) && item.status !== STATUS.pending), [items]);
  const chosenKeys = Object.keys(known);
  const { data: preStatus, isError: statusFailed } = usePreAssessmentStatus(step === 3 ? chosenKeys : []);

  useEffect(() => {
    if (!plan) return;
    setHasPrior(plan.hasPriorKnowledge);
    setKnown(plan.known || {});
  }, [plan]);

  if (!loading && !user) {
    return (
      <main className="pw-page">
        <div className="pw-narrow pw-card">
          <h1>Sign in to build your pathway</h1>
          <p className="pw-muted">Your pathway is saved to your account so tests and credentials can count toward your certificate.</p>
          <Link className="pw-btn pw-btn--primary" to="/login">Sign in</Link>
        </div>
      </main>
    );
  }
  if (notFound) {
    return (
      <main className="pw-page">
        <div className="pw-narrow pw-card">
          <h1>Specialization not found</h1>
          <Link className="pw-btn pw-btn--secondary" to="/specializations">See all specializations</Link>
        </div>
      </main>
    );
  }
  if (loading || !spec) {
    return (
      <main className="pw-page" aria-busy="true">
        <div className="pw-narrow pw-card"><p className="pw-muted">Loading your pathway…</p></div>
      </main>
    );
  }

  const toggleCourse = (key) => {
    setKnown((current) => {
      if (current[key]) {
        const { [key]: _removed, ...rest } = current;
        return rest;
      }
      return { ...current, [key]: { source: "" } };
    });
  };

  const setSource = (key, source) => setKnown((current) => ({ ...current, [key]: { source } }));

  const goNext = async () => {
    setError("");
    if (step === 0) {
      if (hasPrior === null) return setError("Choose yes or no to continue.");
      if (!hasPrior) {
        setSaving(true);
        try {
          await savePlan(user.uid, spec, { hasPriorKnowledge: false, known: {} });
          await refresh();
          toast?.push("Pathway saved. Every course is part of your plan.");
          navigate(`/specializations/${slug}`);
        } catch {
          setError("Couldn't save your pathway. Check your connection and try again.");
        } finally {
          setSaving(false);
        }
        return undefined;
      }
    }
    if (step === 1 && !chosenKeys.length) return setError("Pick at least one course, or go back and choose No.");
    if (step === 2) {
      const missing = chosenKeys.filter((key) => !known[key]?.source);
      if (missing.length) return setError("Pick where you learned each course.");
      setSaving(true);
      try {
        await savePlan(user.uid, spec, { hasPriorKnowledge: true, known });
        await refresh();
      } catch {
        setSaving(false);
        return setError("Couldn't save your pathway. Check your connection and try again.");
      }
      setSaving(false);
    }
    setStep((current) => Math.min(current + 1, STEPS.length - 1));
    return undefined;
  };

  const percent = Math.round(((step + 1) / STEPS.length) * 100);

  return (
    <main className="pw-page">
      <div className="pw-narrow">
        <header className="pw-hero">
          <p className="pw-overline">Hybrid pathway · {spec.name}</p>
          <h1>Skip what you already know</h1>
          <p>Prove a course with a short test or a college credential, and it counts toward your certificate.</p>
        </header>

        <section className="pw-card" aria-labelledby="pw-step-title">
          <p className="pw-muted" aria-live="polite">
            Step {step + 1} of {STEPS.length}: {STEPS[step]}
          </p>
          <div className="pw-progress" role="progressbar" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100} aria-label="Setup progress">
            <span style={{ width: `${percent}%` }} />
          </div>

          <AnimatePresence mode="wait">
            {step === 0 ? (
              <StepFrame step={0}>
                <h2 id="pw-step-title">Do you already know any course in this pathway?</h2>
                <div className="pw-options" role="radiogroup">
                  <label className="pw-option">
                    <input type="radio" name="prior" checked={hasPrior === true} onChange={() => setHasPrior(true)} />
                    <div>
                      <strong>Yes, I've learned some of it</strong>
                      <span>From an online platform, a college course, or on my own.</span>
                    </div>
                  </label>
                  <label className="pw-option">
                    <input type="radio" name="prior" checked={hasPrior === false} onChange={() => setHasPrior(false)} />
                    <div>
                      <strong>No, I'm starting fresh</strong>
                      <span>Every course stays in your pathway. You can change this later.</span>
                    </div>
                  </label>
                </div>
              </StepFrame>
            ) : null}

            {step === 1 ? (
              <StepFrame step={1}>
                <h2 id="pw-step-title">Which courses do you already know?</h2>
                {open.length ? (
                  <div className="pw-options">
                    {open.map((item) => (
                      <label className="pw-option" key={item.key}>
                        <input type="checkbox" checked={Boolean(known[item.key])} onChange={() => toggleCourse(item.key)} />
                        <div>
                          <strong>{item.name}</strong>
                          <span>{item.durationWeeks} weeks{item.description ? ` · ${item.description}` : ""}</span>
                        </div>
                      </label>
                    ))}
                  </div>
                ) : (
                  <p className="pw-muted">Every course is already done, credited or under review.</p>
                )}
              </StepFrame>
            ) : null}

            {step === 2 ? (
              <StepFrame step={2}>
                <h2 id="pw-step-title">Where did you learn each one?</h2>
                <p className="pw-help">Online platforms are checked with a short test. College courses are checked by our team using your credential ID.</p>
                {chosenKeys.map((key) => {
                  const item = items.find((course) => course.key === key);
                  if (!item) return null;
                  const id = `source-${key}`;
                  return (
                    <div className="pw-field" key={key}>
                      <label htmlFor={id}>{item.name}</label>
                      <select id={id} className="pw-input" value={known[key]?.source || ""} onChange={(event) => setSource(key, event.target.value)}>
                        <option value="">Choose a source</option>
                        <optgroup label="Online platform (take a test)">
                          {PROVIDERS.filter((provider) => provider.type === "platform").map((provider) => (
                            <option key={provider.id} value={provider.id}>{provider.name}</option>
                          ))}
                        </optgroup>
                        <optgroup label="Institution (submit a credential)">
                          {PROVIDERS.filter((provider) => provider.type === "institution").map((provider) => (
                            <option key={provider.id} value={provider.id}>{provider.name}</option>
                          ))}
                        </optgroup>
                      </select>
                    </div>
                  );
                })}
              </StepFrame>
            ) : null}

            {step === 3 ? (
              <StepFrame step={3}>
                <h2 id="pw-step-title">Your next steps</h2>
                <p className="pw-help">Pass mark is 70%. Each test can be taken once every 7 days.</p>
                <ul className="pw-list">
                  {chosenKeys.map((key) => {
                    const item = items.find((course) => course.key === key);
                    if (!item) return null;
                    const source = known[key]?.source;
                    const test = preStatus?.[key];
                    const credential = isInstitution(source) || (test && !test.available);
                    return (
                      <li className="pw-row" key={key}>
                        <div>
                          <h3>{item.name}</h3>
                          <span className="pw-muted">
                            {providerById(source)?.name}
                            {test && !test.available && !isInstitution(source) ? " · no test for this course yet, submit a certificate instead" : ""}
                          </span>
                        </div>
                        {isDone(item.status) || item.status === STATUS.pending ? (
                          <StatusChip status={item.status} />
                        ) : credential ? (
                          <Link className="pw-btn pw-btn--secondary pw-btn--sm" to={`/specializations/${slug}/credential/${key}`}>
                            <ScrollText size={16} strokeWidth={1.75} aria-hidden="true" /> Submit credential
                          </Link>
                        ) : test?.retakeInMs > 0 ? (
                          <span className="pw-muted">Retake in {Math.ceil(test.retakeInMs / 86_400_000)} day(s)</span>
                        ) : test?.available ? (
                          <Link className="pw-btn pw-btn--primary pw-btn--sm" to={`/specializations/${slug}/assess/${key}`}>
                            <BadgeCheck size={16} strokeWidth={1.75} aria-hidden="true" /> Take the test
                          </Link>
                        ) : (
                          <span className="pw-muted">{statusFailed ? "Test unavailable right now" : "Checking…"}</span>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </StepFrame>
            ) : null}
          </AnimatePresence>

          {error ? (
            <p className="pw-error" role="alert">
              <AlertCircle size={16} strokeWidth={1.75} aria-hidden="true" /> {error}
            </p>
          ) : null}

          <div className="pw-actions">
            {step > 0 ? (
              <button type="button" className="pw-btn pw-btn--secondary" onClick={() => { setError(""); setStep(step - 1); }}>
                <ArrowLeft size={16} strokeWidth={1.75} aria-hidden="true" /> Back
              </button>
            ) : (
              <Link className="pw-btn pw-btn--secondary" to={`/specializations/${slug}`}>Cancel</Link>
            )}
            {step < STEPS.length - 1 ? (
              <button type="button" className="pw-btn pw-btn--primary" onClick={goNext} disabled={saving}>
                {saving ? "Saving…" : step === 2 ? "Save and continue" : step === 0 && hasPrior === false ? "Save pathway" : "Continue"}
                <ArrowRight size={16} strokeWidth={1.75} aria-hidden="true" />
              </button>
            ) : (
              <Link className="pw-btn pw-btn--primary" to={`/specializations/${slug}`}>See my pathway</Link>
            )}
          </div>
        </section>
      </div>
    </main>
  );
}
