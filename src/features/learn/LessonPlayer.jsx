import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import DOMPurify from "dompurify";
import { ArrowLeft, ArrowRight, CheckCircle2, Circle, CircleDot, ListOrdered, X } from "lucide-react";
import { onAuthStateChanged } from "firebase/auth";
import { auth } from "../../firebase/firebase";
import { findCourse, flattenLessons, loadCourses } from "./catalog";
import { readEnrollment, saveLessonProgress } from "./enroll";
import "./learn.css";

function LessonBody({ lesson }) {
  if (!lesson) return null;
  if (lesson.type === "video") {
    return <iframe className="learn-frame" title={lesson.title} src={lesson.content} allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowFullScreen />;
  }
  if (lesson.type === "pdf") {
    return <iframe className="learn-frame learn-frame--pdf" title={lesson.title} src={lesson.content} />;
  }
  if (lesson.type === "image") {
    return <img className="learn-lesson-img" alt={lesson.title} src={lesson.content} loading="lazy" />;
  }
  if (lesson.type === "code") {
    return <pre className="learn-prose"><code>{lesson.content}</code></pre>;
  }
  return <div className="learn-prose" dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(lesson.content || lesson.summary || "") }} />;
}

export default function LessonPlayer() {
  const { slug, lessonId } = useParams();
  const [course, setCourse] = useState(null);
  const [user, setUser] = useState(null);
  const [enrollment, setEnrollment] = useState(null);
  const [message, setMessage] = useState("");

  useEffect(() => onAuthStateChanged(auth, setUser), []);
  useEffect(() => {
    loadCourses().then((courses) => setCourse(findCourse(courses, slug)));
  }, [slug]);

  const lessons = flattenLessons(course);
  const index = Math.max(0, lessons.findIndex((lesson) => lesson.id === lessonId));
  const lesson = lessons[index];
  const prev = lessons[index - 1];
  const next = lessons[index + 1];

  const lessonKey = lesson?.id;
  useEffect(() => {
    if (!user || !course || !lessonKey) return;
    saveLessonProgress(user.uid, course, lessonKey)
      .then(setEnrollment)
      .catch((error) => setMessage(error.message));
  }, [user, course, lessonKey]);

  useEffect(() => {
    if (!user || !course) return;
    readEnrollment(user.uid, course.id).then(setEnrollment);
  }, [user, course]);

  if (!course) {
    return <div className="learn-page"><div className="learn-wrap"><p>Loading lesson…</p></div></div>;
  }
  if (!lesson) {
    return <div className="learn-page"><div className="learn-wrap"><p>This course has no lessons yet.</p></div></div>;
  }

  const progress = enrollment?.progressPct || 0;
  const outline = (
    <ol className="learn-outline-list">
      {lessons.map((item, itemIndex) => {
        const done = Boolean(enrollment?.lessonsDone?.[item.id]);
        const current = item.id === lesson.id;
        const Icon = current ? CircleDot : done ? CheckCircle2 : Circle;
        return (
          <li key={item.id}>
            <Link
              className={current ? "is-current" : done ? "is-done" : undefined}
              aria-current={current ? "page" : undefined}
              to={`/courses/${course.slug}/learn/${item.id}`}
            >
              <Icon size={16} strokeWidth={1.75} aria-hidden="true" />
              <span>{itemIndex + 1}. {item.title}</span>
              {done && !current ? <span className="sr-only"> (done)</span> : null}
            </Link>
          </li>
        );
      })}
    </ol>
  );

  return (
    <div className="learn-page learn-focus">
      {/* Focus bar: course title + progress + exit (DESIGN_PRINCIPLES §8 lesson player) */}
      <div className="learn-focusbar">
        <div className="learn-wrap learn-focusbar-inner">
          <Link className="learn-exit" to={`/courses/${course.slug}`} aria-label={`Exit to ${course.title}`}>
            <X size={18} strokeWidth={1.75} aria-hidden="true" />
          </Link>
          <p className="learn-focus-title">{course.title}</p>
          <div className="learn-focus-progress" role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100} aria-label="Course progress">
            <span style={{ width: `${progress}%` }} />
          </div>
          <span className="learn-focus-pct">{progress}%</span>
        </div>
      </div>

      <div className="learn-wrap learn-player">
        <aside className="learn-panel learn-outline" aria-label="Course outline">
          <p className="studio-kicker">Outline</p>
          {outline}
        </aside>
        <details className="learn-outline-drawer">
          <summary>
            <ListOrdered size={16} strokeWidth={1.75} aria-hidden="true" /> Lesson {index + 1} of {lessons.length} · outline
          </summary>
          {outline}
        </details>

        <article className="learn-lesson">
          <p className="studio-kicker">{lesson.moduleTitle} · {lesson.type} · {lesson.durationMin} min</p>
          <h1 className="learn-title">{lesson.title}</h1>
          {lesson.summary && lesson.type !== "text" ? <p className="learn-muted">{lesson.summary}</p> : null}
          <LessonBody lesson={lesson} />
          <p className="learn-muted">{user ? `Progress saves automatically · ${progress}% of this course done.` : "Sign in to save progress and resume later."}</p>
          {message ? <p className="learn-error">{message}</p> : null}
        </article>
      </div>

      <nav className="learn-bottombar" aria-label="Lesson navigation">
        <div className="learn-wrap learn-bottombar-inner">
          {prev ? (
            <Link className="studio-btn studio-btn--line" to={`/courses/${course.slug}/learn/${prev.id}`}>
              <ArrowLeft size={16} strokeWidth={1.75} aria-hidden="true" /> Previous
            </Link>
          ) : <span />}
          {next ? (
            <Link className="studio-btn studio-btn--dark" to={`/courses/${course.slug}/learn/${next.id}`}>
              Next lesson <ArrowRight size={16} strokeWidth={1.75} aria-hidden="true" />
            </Link>
          ) : (
            <Link className="studio-btn studio-btn--dark" to={`/courses/${course.slug}/assess/final`}>Take the final test</Link>
          )}
        </div>
      </nav>
    </div>
  );
}
