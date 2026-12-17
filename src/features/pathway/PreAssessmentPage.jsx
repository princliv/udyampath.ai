import { Link, useParams } from "react-router-dom";
import Assessment from "../learn/Assessment";
import { usePathway } from "./api";
import { isDone } from "./pathway";
import { StatusChip } from "./StatusChip";
import "./pathway.css";

/** /specializations/:slug/assess/:courseKey — the "recognized platform" branch of PLAN §3.1. */
export default function PreAssessmentPage() {
  const { slug, courseKey } = useParams();
  const { spec, items, loading, notFound } = usePathway(slug);
  const course = items.find((item) => item.key === courseKey);

  if (loading) {
    return (
      <main className="pw-page" aria-busy="true">
        <div className="pw-narrow pw-card"><p className="pw-muted">Loading…</p></div>
      </main>
    );
  }
  if (notFound || !course) {
    return (
      <main className="pw-page">
        <div className="pw-narrow pw-card">
          <h1>Course not found in this pathway</h1>
          <Link className="pw-btn pw-btn--secondary" to={spec ? `/specializations/${slug}` : "/specializations"}>Back</Link>
        </div>
      </main>
    );
  }
  if (isDone(course.status)) {
    return (
      <main className="pw-page">
        <div className="pw-narrow pw-card">
          <h1>{course.name}</h1>
          <StatusChip status={course.status} />
          <p className="pw-muted">This course already counts toward your certificate. No test needed.</p>
          <Link className="pw-btn pw-btn--secondary" to={`/specializations/${slug}`}>Back to the pathway</Link>
        </div>
      </main>
    );
  }
  return (
    <Assessment
      key={course.key}
      kind="pre"
      courseId={course.key}
      courseTitle={`${course.name} · pre-assessment`}
      backTo={`/specializations/${slug}`}
      backLabel="Back to my pathway"
    />
  );
}
