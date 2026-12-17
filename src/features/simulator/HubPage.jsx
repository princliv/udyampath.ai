import { Link } from "react-router-dom";
import { Award, Clock, Lock, MessagesSquare, PlayCircle, RotateCcw } from "lucide-react";
import { useSimulatorState, useTracks } from "./api";
import "./simulator.css";

function TrackStatus({ trackId, taskCount }) {
  const { user, data, isLoading, isError } = useSimulatorState(trackId);
  if (!user) return <span className="sm-chip sm-chip--neutral"><Lock size={14} strokeWidth={1.75} aria-hidden="true" /> Sign in to check access</span>;
  if (isLoading) return <span className="sm-chip sm-chip--neutral">Checking…</span>;
  if (isError) return <span className="sm-chip sm-chip--neutral">Status unavailable</span>;
  if (!data.unlocked) return <span className="sm-chip sm-chip--neutral"><Lock size={14} strokeWidth={1.75} aria-hidden="true" /> Locked</span>;
  const run = data.run;
  if (!run) return <span className="sm-chip sm-chip--info"><PlayCircle size={14} strokeWidth={1.75} aria-hidden="true" /> Unlocked · not started</span>;
  if (run.state === "completed") return <span className="sm-chip sm-chip--gold"><Award size={14} strokeWidth={1.75} aria-hidden="true" /> Job-Ready Badge earned</span>;
  if (run.state === "needs_rework") return <span className="sm-chip sm-chip--warning"><RotateCcw size={14} strokeWidth={1.75} aria-hidden="true" /> Task {run.taskIndex + 1} needs rework</span>;
  if (run.state === "task_assigned") return <span className="sm-chip sm-chip--info"><Clock size={14} strokeWidth={1.75} aria-hidden="true" /> Task {run.taskIndex + 1} of {taskCount} due</span>;
  return <span className="sm-chip sm-chip--info"><PlayCircle size={14} strokeWidth={1.75} aria-hidden="true" /> In training · task {run.taskIndex + 1} of {taskCount}</span>;
}

/** /simulator — tracks unlocked by certificates, plus the existing interview practice (PLAN §3.3). */
export default function HubPage() {
  const { data: tracks = [], isLoading, isError } = useTracks();
  return (
    <main className="sm-page">
      <div className="sm-wrap">
        <header className="sm-hero">
          <p className="sm-overline">Job simulator</p>
          <h1>Do the job before you get the job</h1>
          <p>Real tasks with real deadlines at a fictional company. Pass them all and you earn a Job-Ready Badge that recruiters see on your applications.</p>
        </header>

        {isError ? <p className="sm-card sm-error">Couldn't load tracks. Check your connection and refresh.</p> : null}
        <ul className="sm-tracks" aria-busy={isLoading || undefined}>
          {tracks.map((track) => (
            <li key={track.id} className="sm-card sm-track">
              <p className="sm-overline sm-overline--accent">{track.field}</p>
              <h2><Link to={`/simulator/${track.id}`} className="sm-track-link">{track.title}</Link></h2>
              <p className="sm-muted">{track.company} · {track.tasks.length} tasks · {track.tasks.map((task) => task.type).filter((v, i, a) => a.indexOf(v) === i).join(" + ")}</p>
              <p>{track.summary}</p>
              <TrackStatus trackId={track.id} taskCount={track.tasks.length} />
              <p className="sm-muted sm-small">Unlocks with the {track.field} specialization certificate.</p>
            </li>
          ))}
          <li className="sm-card sm-track">
            <p className="sm-overline sm-overline--accent">No unlock needed</p>
            <h2><Link to="/job-simulator" className="sm-track-link">Interview simulator — quick practice</Link></h2>
            <p className="sm-muted">10 roles · 4 levels · 3 rounds</p>
            <p>Practise interview rounds for the role you want, any time.</p>
            <span className="sm-chip sm-chip--info"><MessagesSquare size={14} strokeWidth={1.75} aria-hidden="true" /> Open to everyone</span>
          </li>
        </ul>
      </div>
    </main>
  );
}
