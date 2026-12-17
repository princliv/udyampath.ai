import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { AlertTriangle, ArrowLeft, Award, BookOpen, Check, Lock, Send } from "lucide-react";
import { simulatorError, useSimulatorState, useTracks } from "./api";
import { BadgeMoment, DeadlineTimer, FeedbackList } from "./parts";
import "./simulator.css";

function TaskSteps({ track, run }) {
  const doneCount = run?.state === "completed" ? track.tasks.length : run?.taskIndex || 0;
  return (
    <ol className="sm-steps" aria-label="Tasks">
      {track.tasks.map((task, index) => {
        const state = index < doneCount ? "done" : index === doneCount && run?.state !== "completed" ? "current" : "upcoming";
        return (
          <li key={task.id} className={`sm-step sm-step--${state}`} aria-current={state === "current" ? "step" : undefined}>
            <span className="sm-step-dot" aria-hidden="true">{state === "done" ? <Check size={14} strokeWidth={2} /> : index + 1}</span>
            <span>{task.title}</span>
            <span className="sr-only">{state === "done" ? "done" : state === "current" ? "current task" : "not started"}</span>
          </li>
        );
      })}
    </ol>
  );
}

function Training({ track }) {
  return (
    <div className="sm-training">
      {track.training.map((section) => (
        <section key={section.title}>
          <h3>{section.title}</h3>
          <p>{section.body}</p>
          {section.moduleRefs.map((ref) => (
            <Link key={ref.label} className="sm-revise" to={`/specializations/${ref.specId}`}>
              <BookOpen size={16} strokeWidth={1.75} aria-hidden="true" /> {ref.label}
            </Link>
          ))}
        </section>
      ))}
    </div>
  );
}

function Brief({ task, variant, run, clockOffset }) {
  const rows = task.variants?.[variant]?.rows || [];
  return (
    <div className="sm-brief">
      <p className="sm-overline">Task · {task.type === "data" ? "data" : "scenario"}</p>
      <h2>{task.title}</h2>
      {run?.dueAt ? <DeadlineTimer dueAt={run.dueAt} clockOffset={clockOffset} /> : null}
      <p>{task.brief}</p>
      <h3>Deliverables</h3>
      <ul>{task.deliverables.map((item) => <li key={item}>{item}</li>)}</ul>
      {rows.length ? (
        <div className="sm-table-wrap">
          <table className="sm-table">
            <caption className="sr-only">Data for this task</caption>
            <thead><tr>{task.columns.map((column) => <th key={column} scope="col">{column}</th>)}</tr></thead>
            <tbody>
              {rows.map((row, index) => (
                <tr key={index}>{row.map((cell, cellIndex) => <td key={cellIndex}>{cell === "" ? <span className="sm-blank">(blank)</span> : typeof cell === "number" ? cell.toLocaleString("en-IN") : cell}</td>)}</tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </div>
  );
}

function AnswerForm({ task, onSubmit, busy }) {
  const [answers, setAnswers] = useState({});
  const set = (id, value) => setAnswers((current) => ({ ...current, [id]: value }));
  const missing = task.type === "scenario"
    ? task.questions.some((question) => answers[question.id] === undefined)
    : task.inputs.some((input) => String(answers[input.id] ?? "").trim() === "");
  return (
    <form
      className="sm-answer"
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit(answers);
      }}
    >
      <h2>Your work</h2>
      {task.type === "scenario"
        ? task.questions.map((question) => (
            <fieldset key={question.id} className="sm-question">
              <legend>{question.prompt}</legend>
              {question.options.map((option, index) => (
                <label key={option} className="sm-choice">
                  <input type="radio" name={question.id} checked={answers[question.id] === index} onChange={() => set(question.id, index)} />
                  <span>{option}</span>
                </label>
              ))}
            </fieldset>
          ))
        : task.inputs.map((input) => (
            <div key={input.id} className="sm-field">
              <label htmlFor={`in-${input.id}`}>{input.label}</label>
              {input.kind === "choice" ? (
                <select id={`in-${input.id}`} className="sm-input" value={answers[input.id] || ""} onChange={(event) => set(input.id, event.target.value)}>
                  <option value="">Choose</option>
                  {input.options.map((option) => <option key={option}>{option}</option>)}
                </select>
              ) : (
                <input id={`in-${input.id}`} className="sm-input" inputMode="decimal" value={answers[input.id] || ""} onChange={(event) => set(input.id, event.target.value)} autoComplete="off" />
              )}
            </div>
          ))}
      <p className="sm-help">Numbers can include ₹, % or commas. One decimal place is enough.</p>
      <button type="submit" className="sm-btn sm-btn--primary" disabled={busy || missing}>
        <Send size={16} strokeWidth={1.75} aria-hidden="true" /> {busy ? "Grading…" : "Submit task"}
      </button>
    </form>
  );
}

/** /simulator/:trackId — two panes on desktop, tabs on mobile (DESIGN_PRINCIPLES §8 Simulator workspace). */
export default function WorkspacePage() {
  const { trackId } = useParams();
  const tracks = useTracks();
  const track = tracks.data?.find((item) => item.id === trackId);
  const sim = useSimulatorState(trackId);
  const [tab, setTab] = useState("task");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [lastGrade, setLastGrade] = useState(null);
  const [celebrate, setCelebrate] = useState(false);
  const run = sim.data?.run || null;

  useEffect(() => {
    if (run && ["training"].includes(run.state)) setTab("training");
  }, [run?.state]); // eslint-disable-line react-hooks/exhaustive-deps

  const task = useMemo(() => (track && run?.currentTaskId ? track.tasks.find((item) => item.id === run.currentTaskId) : null), [track, run]);
  const grade = lastGrade || (run?.lastFeedback?.kind === "graded" ? run.lastFeedback : null);

  const act = async (fn) => {
    setError("");
    setBusy(true);
    try {
      return await fn();
    } catch (err) {
      setError(simulatorError(err));
      sim.refetch();
      return null;
    } finally {
      setBusy(false);
    }
  };

  const start = () => act(async () => {
    setLastGrade(null);
    await sim.start();
    setTab("task");
  });

  const submit = (answers) => act(async () => {
    const result = await sim.submit(answers);
    setLastGrade(result.grade.passed ? null : result.grade);
    if (result.run.state === "completed") setCelebrate(true);
    window.scrollTo({ top: 0, behavior: "smooth" });
  });

  if (tracks.isLoading || sim.authLoading) return <main className="sm-page" aria-busy="true"><div className="sm-wrap"><div className="sm-card sm-skeleton" /></div></main>;
  if (!track) {
    return <main className="sm-page"><div className="sm-wrap sm-card"><h1>Simulator track not found</h1><Link className="sm-btn sm-btn--secondary" to="/simulator">All tracks</Link></div></main>;
  }

  const header = (
    <header className="sm-hero">
      <Link className="sm-back" to="/simulator"><ArrowLeft size={16} strokeWidth={1.75} aria-hidden="true" /> All tracks</Link>
      <p className="sm-overline">Job simulator · {track.field}</p>
      <h1>{track.title} at {track.company}</h1>
      <p>{track.summary}</p>
      <TaskSteps track={track} run={run} />
    </header>
  );

  if (!sim.user) {
    return <main className="sm-page"><div className="sm-wrap">{header}<div className="sm-card"><p>Sign in to start this simulator. Your progress and deadlines are saved to your account.</p><Link className="sm-btn sm-btn--primary" to="/login">Sign in</Link></div></div></main>;
  }
  if (sim.isError) {
    return <main className="sm-page"><div className="sm-wrap">{header}<div className="sm-card"><p className="sm-error">{simulatorError(sim.error)}</p><button type="button" className="sm-btn sm-btn--secondary" onClick={() => sim.refetch()}>Try again</button></div></div></main>;
  }
  if (sim.isLoading) return <main className="sm-page" aria-busy="true"><div className="sm-wrap">{header}<div className="sm-card sm-skeleton" /></div></main>;

  if (!sim.data.unlocked) {
    return (
      <main className="sm-page">
        <div className="sm-wrap">
          {header}
          <div className="sm-card sm-locked">
            <Lock size={24} strokeWidth={1.75} aria-hidden="true" />
            <div>
              <h2>Unlocks with the {track.field} certificate</h2>
              <p>Finish or get credit for every course in the {track.field} specialization, issue the certificate, and this simulator opens. Courses you already know can be credited through the hybrid pathway.</p>
              <Link className="sm-btn sm-btn--primary" to={`/specializations/${track.specId}`}>Go to {track.field}</Link>
            </div>
          </div>
          <div className="sm-card"><h2>What you'll train on</h2><Training track={track} /></div>
        </div>
      </main>
    );
  }

  if (run?.state === "completed") {
    return (
      <main className="sm-page">
        <div className="sm-wrap">
          {header}
          {celebrate && run.badgeId ? <BadgeMoment badgeId={run.badgeId} field={track.field} onClose={() => setCelebrate(false)} /> : null}
          <div className="sm-card sm-done">
            <Award size={28} strokeWidth={1.75} aria-hidden="true" />
            <div>
              <h2>Track complete</h2>
              <p>Every task passed. Your Job-Ready Badge in {track.field} is on your applications.</p>
              <div className="sm-actions">
                {run.badgeId ? <Link className="sm-btn sm-btn--primary" to={`/verify/badge/${run.badgeId}`}>View badge</Link> : null}
                <Link className="sm-btn sm-btn--secondary" to="/jobs">Find jobs</Link>
              </div>
            </div>
          </div>
        </div>
      </main>
    );
  }

  const assigned = run?.state === "task_assigned" && task;
  const missed = run?.lastFeedback?.kind === "missed" && run.state === "training";
  const rework = run?.state === "needs_rework";

  return (
    <main className="sm-page">
      <div className="sm-wrap">
        {header}
        {error ? <p className="sm-card sm-error" role="alert">{error}</p> : null}
        {missed ? (
          <p className="sm-card sm-banner sm-banner--warning" role="status">
            <AlertTriangle size={18} strokeWidth={1.75} aria-hidden="true" /> The deadline for this task passed. Review the training, then take it again — you'll get a fresh version of the task.
          </p>
        ) : null}

        <div className="sm-tabs" role="tablist" aria-label="Workspace">
          <button type="button" role="tab" aria-selected={tab === "training"} className={tab === "training" ? "sm-tab is-active" : "sm-tab"} onClick={() => setTab("training")}>Training</button>
          <button type="button" role="tab" aria-selected={tab === "task"} className={tab === "task" ? "sm-tab is-active" : "sm-tab"} onClick={() => setTab("task")}>Task</button>
        </div>

        <div className="sm-panes">
          <section className={`sm-card sm-pane ${tab === "training" ? "is-shown" : ""}`} aria-label="Training">
            <h2>Training</h2>
            <Training track={track} />
          </section>
          <section className={`sm-card sm-pane ${tab === "task" ? "is-shown" : ""}`} aria-label="Task">
            {assigned ? (
              <div className="sm-task-grid">
                <Brief task={task} variant={run.variant} run={run} clockOffset={sim.data.clockOffset} />
                <AnswerForm key={`${task.id}-${run.variant}-${run.assignedAt}`} task={task} onSubmit={submit} busy={busy} />
              </div>
            ) : rework ? (
              <div>
                <h2>Not there yet — here's what to fix</h2>
                <FeedbackList grade={grade} />
                <p className="sm-help">When you've revised, take the task again. You'll get a fresh version with new numbers.</p>
                <button type="button" className="sm-btn sm-btn--primary" onClick={start} disabled={busy}>{busy ? "Assigning…" : "I've revised — try again"}</button>
              </div>
            ) : (
              <div>
                <h2>{run ? "Ready for the next task?" : "Ready when you are"}</h2>
                <p>Read the training first. Once you start, the task's deadline begins ({track.tasks[run?.taskIndex || 0]?.deadlineHours} hours).</p>
                <button type="button" className="sm-btn sm-btn--primary" onClick={start} disabled={busy}>{busy ? "Assigning…" : "I'm ready — assign the task"}</button>
              </div>
            )}
          </section>
        </div>
      </div>
    </main>
  );
}
