import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, test } from "vitest";
import { assign, badgeEvidence, dueReminder, expire, gradeTask, markReminded, newRun, pickVariant, submit, trackFromKeys } from "./simulator";

const keys = JSON.parse(readFileSync(join(process.cwd(), "functions", "data", "simulatorKeys.json"), "utf8"));
const publicTracks = JSON.parse(readFileSync(join(process.cwd(), "public", "simulatorTracks.json"), "utf8")).tracks;
const analyst = publicTracks.find((track) => track.id === "data-analyst");
const track = trackFromKeys(keys["data-analyst"], "data-analyst");
const HOUR = 3600 * 1000;
const first = () => 0;

function rightAnswers(taskId, variant) {
  return { ...keys["data-analyst"].tasks[taskId].variants[variant] };
}

describe("content", () => {
  test("key order matches the public task order", () => {
    expect(track.tasks.map((task) => task.id)).toEqual(analyst.tasks.map((task) => task.id));
  });

  test("public tracks never carry an answer or a hint", () => {
    const text = JSON.stringify(publicTracks);
    expect(text).not.toMatch(/"expected"|"hint"/);
    for (const t of publicTracks) {
      for (const task of t.tasks) {
        for (const check of task.checks) expect(check.moduleRef?.courseKey).toBeTruthy();
      }
    }
  });

  test("data variants have different answers", () => {
    const v = keys["data-analyst"].tasks["clean-sales"].variants;
    expect(v.v1).not.toEqual(v.v2);
  });
});

describe("state machine", () => {
  test("training → assigned with a deadline", () => {
    const run = assign(newRun({ uid: "u", trackId: "data-analyst", now: 0 }), track, 1000, first);
    expect(run.state).toBe("task_assigned");
    expect(run.currentTaskId).toBe("clean-sales");
    expect(run.dueAt).toBe(1000 + 48 * HOUR);
  });

  test("a missed deadline sends the learner back to training, and the task returns as a new variant", () => {
    let run = assign(newRun({ uid: "u", trackId: "t", now: 0 }), track, 0, first);
    const firstVariant = run.variant;
    expect(expire(run, 47 * HOUR)).toBe(run);
    run = expire(run, 49 * HOUR);
    expect(run.state).toBe("training");
    expect(run.lastFeedback.kind).toBe("missed");
    run = assign(run, track, 50 * HOUR, first);
    expect(run.variant).not.toBe(firstVariant);
  });

  test("an incorrect submission → needs rework with lesson links; resubmitting gets a fresh variant", () => {
    let run = assign(newRun({ uid: "u", trackId: "t", now: 0 }), track, 0, first);
    const grade = gradeTask(keys["data-analyst"].tasks["clean-sales"], run.variant, { rows: 8, revenue: 1, top: "Grocery" });
    expect(grade.passed).toBe(false);
    expect(grade.failedChecks[0].moduleRef.courseKey).toBe("python-for-data-science");
    run = submit(run, track, grade, 10, first);
    expect(run.state).toBe("needs_rework");
    const previous = run.variant;
    run = assign(run, track, 20, first);
    expect(run.state).toBe("task_assigned");
    expect(run.variant).not.toBe(previous);
  });

  test("correct answers move to the next task and finish with completed + evidence", () => {
    let run = assign(newRun({ uid: "u", trackId: "t", now: 0 }), track, 0, first);
    let now = 0;
    for (const task of track.tasks) {
      expect(run.currentTaskId).toBe(task.id);
      const grade = gradeTask(keys["data-analyst"].tasks[task.id], run.variant, rightAnswers(task.id, run.variant));
      expect(grade.score).toBe(100);
      now += HOUR;
      run = submit(run, track, grade, now, first);
    }
    expect(run.state).toBe("completed");
    expect(badgeEvidence(run)).toEqual(track.tasks.map((task) => ({ taskId: task.id, score: 100 })));
    const titles = Object.fromEntries(keys["data-analyst"].order.map((task) => [task.id, task.title]));
    expect(badgeEvidence(run, titles)[0]).toEqual({ taskId: "clean-sales", title: "Clean last quarter's sales sheet", score: 100 });
  });

  test("guards: no submit after the deadline, no submit when nothing is assigned, no assign when one is open", () => {
    const run = assign(newRun({ uid: "u", trackId: "t", now: 0 }), track, 0, first);
    const grade = { score: 100, passed: true, failedChecks: [], passedChecks: [] };
    expect(() => submit(run, track, grade, 49 * HOUR)).toThrow(/deadline/);
    expect(() => submit(newRun({ uid: "u", trackId: "t", now: 0 }), track, grade, 1)).toThrow(/Nothing to submit/);
    expect(() => assign(run, track, 1)).toThrow(/Can't assign/);
  });
});

describe("grading", () => {
  test("numbers within tolerance pass, formatting is forgiven", () => {
    const key = keys["data-analyst"].tasks["weekly-kpis"];
    const v = key.variants.v2;
    const grade = gradeTask(key, "v2", { aov: `₹${v.aov.toLocaleString("en-IN")}`, conversion: `${v.conversion}%`, growth: String(v.growth + 0.1) });
    expect(grade.passed).toBe(true);
  });

  test("whole-number answers must be exact: a row count off by one fails", () => {
    const key = keys["data-analyst"].tasks["clean-sales"];
    const v = key.variants.v1;
    const grade = gradeTask(key, "v1", { ...v, rows: v.rows + 1 });
    expect(grade.failedChecks.map((check) => check.checkId)).toEqual(["rows"]);
    expect(gradeTask(key, "v1", { ...v, rows: `${v.rows}.0` }).score).toBe(100);
  });

  test("weights decide the score; 80 is the pass line", () => {
    const key = keys["data-analyst"].tasks["weekly-kpis"];
    const v = key.variants.v1;
    const grade = gradeTask(key, "v1", { aov: v.aov, conversion: v.conversion, growth: 0 });
    expect(grade.score).toBe(60);
    expect(grade.passed).toBe(false);
    expect(grade.failedChecks.map((check) => check.checkId)).toEqual(["growth"]);
  });

  test("scenario answers are option indexes; blanks never count", () => {
    const key = keys["data-analyst"].tasks["manager-chat"];
    expect(gradeTask(key, "v1", key.variants.v1).score).toBe(100);
    expect(gradeTask(key, "v1", {}).score).toBe(0);
  });

  test("unknown variants are rejected and variant picking avoids repeats", () => {
    expect(() => gradeTask(keys["data-analyst"].tasks["clean-sales"], "v9", {})).toThrow();
    expect(pickVariant(["v1", "v2"], "v1", () => 0)).toBe("v2");
    expect(pickVariant(["v1"], "v1", () => 0)).toBe("v1");
  });
});

describe("deadline reminders", () => {
  test("24 h and 2 h reminders fire once each per assignment", () => {
    let run = assign(newRun({ uid: "u", trackId: "t", now: 0 }), track, 0, first);
    expect(dueReminder(run, 10 * HOUR)).toBeNull();
    expect(dueReminder(run, 25 * HOUR)).toBe("24h");
    run = markReminded(run, "24h");
    expect(dueReminder(run, 30 * HOUR)).toBeNull();
    expect(dueReminder(run, 46.5 * HOUR)).toBe("2h");
    run = markReminded(run, "2h");
    expect(dueReminder(run, 47 * HOUR)).toBeNull();
    expect(dueReminder(run, 49 * HOUR)).toBeNull();
  });

  test("a new assignment resets the reminders, and a late first check sends only the 2 h one", () => {
    let run = markReminded(assign(newRun({ uid: "u", trackId: "t", now: 0 }), track, 0, first), "24h");
    run = assign(expire(run, 49 * HOUR), track, 50 * HOUR, first);
    expect(dueReminder(run, 50 * HOUR + 25 * HOUR)).toBe("24h");
    expect(dueReminder(run, 50 * HOUR + 47 * HOUR)).toBe("2h");
  });
});
