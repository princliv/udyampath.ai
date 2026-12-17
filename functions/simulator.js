// Course-End Job Simulator state machine (PLAN §3.3). Pure functions: no Firebase.
//
//   training ──assign──▶ task_assigned ──submit(correct)──▶ task_assigned (next task) … ──▶ completed
//        ▲                    │  │
//        └──deadline missed───┘  └──submit(incorrect)──▶ needs_rework ──assign──▶ task_assigned (new variant)

export const PASS_SCORE = 80;
const HOUR = 60 * 60 * 1000;

export function newRun({ uid, trackId, now }) {
  return { uid, trackId, state: "training", taskIndex: 0, currentTaskId: null, variant: null, assignedAt: null, dueAt: null, lastFeedback: null, badgeId: null, history: [{ at: now, event: "started" }] };
}

/** Pick a variant, avoiding the one the learner just saw (so a missed or failed task comes back different). */
export function pickVariant(variantIds, previous, random = Math.random) {
  const options = variantIds.length > 1 ? variantIds.filter((id) => id !== previous) : variantIds;
  return options[Math.floor(random() * options.length)];
}

function taskAt(track, index) {
  return track.tasks[index] || null;
}

/** Apply a missed deadline if the clock has run out. Returns the same object when nothing changed. */
export function expire(run, now) {
  if (run.state !== "task_assigned" || !run.dueAt || now <= run.dueAt) return run;
  return {
    ...run,
    state: "training",
    lastFeedback: { kind: "missed", taskId: run.currentTaskId },
    history: [...run.history, { at: now, event: "missed", taskId: run.currentTaskId, variant: run.variant }],
  };
}

/** "I'm ready": assign the current task with a fresh deadline. */
export function assign(run, track, now, random = Math.random) {
  if (!["training", "needs_rework"].includes(run.state)) throw new Error(`Can't assign a task from ${run.state}.`);
  const task = taskAt(track, run.taskIndex);
  if (!task) throw new Error("No task to assign.");
  const variant = pickVariant(task.variantIds, run.currentTaskId === task.id ? run.variant : null, random);
  return {
    ...run,
    state: "task_assigned",
    currentTaskId: task.id,
    variant,
    assignedAt: now,
    dueAt: now + task.deadlineHours * HOUR,
    history: [...run.history, { at: now, event: "assigned", taskId: task.id, variant }],
  };
}

/** Record a graded submission and move on. `grade` comes from gradeTask. */
export function submit(run, track, grade, now, random = Math.random) {
  if (run.state !== "task_assigned") throw new Error(`Nothing to submit in ${run.state}.`);
  if (now > run.dueAt) throw new Error("The deadline has passed.");
  const entry = { at: now, event: grade.passed ? "passed" : "failed", taskId: run.currentTaskId, variant: run.variant, score: grade.score };
  if (!grade.passed) {
    return { ...run, state: "needs_rework", lastFeedback: { kind: "graded", taskId: run.currentTaskId, ...grade }, history: [...run.history, entry] };
  }
  const nextIndex = run.taskIndex + 1;
  const passedRun = { ...run, taskIndex: nextIndex, lastFeedback: { kind: "graded", taskId: run.currentTaskId, ...grade }, history: [...run.history, entry] };
  if (nextIndex >= track.tasks.length) {
    return { ...passedRun, state: "completed", currentTaskId: null, variant: null, dueAt: null };
  }
  // Correct → the next task is assigned straight away (PLAN §3.3 diagram).
  return assign({ ...passedRun, state: "training" }, track, now, random);
}

function closeEnough(given, expected, tolerance) {
  const value = Number(String(given ?? "").replace(/[,₹%\s]/g, ""));
  return Number.isFinite(value) && Math.abs(value - Number(expected)) <= tolerance;
}

/**
 * Grade one submission against the server-side key.
 * data: whole-number answers (counts, rupee totals) must be exact (±0.5 so "6.0" is fine);
 * one-decimal figures allow ±0.15 for rounding; text by case-insensitive match.
 * scenario: chosen option index must match.
 * Every failed check carries its lesson link (moduleRef), so feedback points back into the course.
 */
export function gradeTask(taskKey, variant, answers = {}) {
  const expected = taskKey.variants[variant];
  if (!expected) throw new Error(`Unknown variant ${variant}.`);
  const failedChecks = [];
  const passedChecks = [];
  let earned = 0;
  let total = 0;
  for (const check of taskKey.checks) {
    const target = expected[check.id];
    total += check.weight;
    let ok;
    if (taskKey.type === "scenario") ok = Number(answers[check.id]) === Number(target) && answers[check.id] !== "" && answers[check.id] != null;
    else if (typeof target === "number") ok = closeEnough(answers[check.id], target, Number.isInteger(target) ? 0.5 : 0.15);
    else ok = String(answers[check.id] ?? "").trim().toLowerCase() === String(target).toLowerCase();
    if (ok) {
      earned += check.weight;
      passedChecks.push({ checkId: check.id, label: check.label });
    } else {
      failedChecks.push({ checkId: check.id, label: check.label, message: check.hint, skillTag: check.skillTag, moduleRef: check.moduleRef });
    }
  }
  const score = total ? Math.round((earned / total) * 100) : 0;
  return { score, passed: score >= PASS_SCORE, failedChecks, passedChecks };
}

/** Track shape the state machine needs, built from the key file alone (no public files at runtime). */
export function trackFromKeys(trackKey, trackId) {
  return {
    id: trackId,
    tasks: trackKey.order.map((task) => ({ id: task.id, deadlineHours: task.deadlineHours, variantIds: Object.keys(trackKey.tasks[task.id].variants) })),
  };
}

/** Evidence for the badge: the best passing score per task, with the task title when the key file has it. */
export function badgeEvidence(run, titles = {}) {
  const best = {};
  for (const item of run.history) {
    if (item.event === "passed") best[item.taskId] = Math.max(best[item.taskId] || 0, item.score);
  }
  return Object.entries(best).map(([taskId, score]) => (titles[taskId] ? { taskId, title: titles[taskId], score } : { taskId, score }));
}

/**
 * Which deadline reminder is due now, if any (PLAN §3.3: 24 h and 2 h before the deadline).
 * Each reminder fires once per assignment; `remindedFor` remembers which ones were sent.
 */
export function dueReminder(run, now) {
  if (run.state !== "task_assigned" || !run.dueAt || now >= run.dueAt) return null;
  const left = run.dueAt - now;
  const sent = run.remindedFor?.assignedAt === run.assignedAt ? run.remindedFor.marks || [] : [];
  if (left <= 2 * HOUR && !sent.includes("2h")) return "2h";
  if (left <= 24 * HOUR && left > 2 * HOUR && !sent.includes("24h")) return "24h";
  return null;
}

export function markReminded(run, mark) {
  const sent = run.remindedFor?.assignedAt === run.assignedAt ? run.remindedFor.marks || [] : [];
  return { ...run, remindedFor: { assignedAt: run.assignedAt, marks: [...sent, mark] } };
}
