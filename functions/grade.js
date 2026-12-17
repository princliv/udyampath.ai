export const PASS_MARK = 70;
export const TESTED_OUT_MARK = 80;
export const RETAKE_MS = 7 * 24 * 60 * 60 * 1000;
export const PRE_QUESTION_COUNT = 8;
// A pre-assessment credits a whole course, so it only runs on a course-specific bank this big.
export const PRE_MIN_BANK = 6;

function shuffled(items, random) {
  const copy = items.slice();
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/** Shuffles a question's options and moves the answer key with them. The attempt stores the result server-side. */
export function shuffleOptions(question, random = Math.random) {
  const order = shuffled(
    question.options.map((_, index) => index),
    random,
  );
  return {
    ...question,
    options: order.map((index) => question.options[index]),
    correct: order.indexOf(Number(question.correct)),
  };
}

/**
 * Picks the questions for one sitting.
 * Pre-assessments never fall back to the generic "*" pool: three generic questions
 * must not be able to credit a whole course. They draw a random subset so two
 * learners don't get the same paper.
 */
export function selectQuestions(banks, { courseId, kind, limit, random = Math.random }) {
  if (kind === "pre") {
    const pool = banks.filter((question) => question.usage === "pre" && question.courseId === courseId);
    if (pool.length < PRE_MIN_BANK) return [];
    return shuffled(pool, random)
      .slice(0, limit || PRE_QUESTION_COUNT)
      .map((question) => shuffleOptions(question, random));
  }
  const pool = banks.filter((question) => question.usage === kind && (question.courseId === courseId || question.courseId === "*"));
  const specific = pool.filter((question) => question.courseId === courseId);
  return (specific.length ? specific : pool).slice(0, limit || 5);
}

export function preBankSize(banks, courseId) {
  return banks.filter((question) => question.usage === "pre" && question.courseId === courseId).length;
}

export function publicQuestion(question) {
  return { id: question.id, prompt: question.prompt, options: question.options };
}

function addTo(map, key, label, ok) {
  if (!key) return;
  const entry = map[key] || { label: label || key, correct: 0, total: 0, pct: 0 };
  entry.total += 1;
  if (ok) entry.correct += 1;
  entry.pct = Math.round((entry.correct / entry.total) * 100);
  map[key] = entry;
}

export function gradeAttempt(questions, answers = {}, { passMark = PASS_MARK } = {}) {
  let correct = 0;
  const perModule = {};
  const perSkill = {};
  const perQuestion = questions.map((question) => {
    const ok = String(answers[question.id] ?? "") === String(question.correct);
    if (ok) correct += 1;
    addTo(perModule, question.moduleId, question.moduleTitle || question.skillTag, ok);
    addTo(perSkill, question.skillTag, question.skillTag, ok);
    return {
      id: question.id,
      correct: ok,
      explanation: question.explanation || "",
      moduleId: question.moduleId || null,
      skillTag: question.skillTag || null,
    };
  });
  const total = questions.length;
  const score = total ? Math.round((correct / total) * 100) : 0;
  const testedOut = Object.entries(perModule)
    .filter(([, value]) => value.pct >= TESTED_OUT_MARK)
    .map(([moduleId]) => moduleId);
  const weakSkills = Object.entries(perSkill)
    .filter(([, value]) => value.pct < passMark)
    .sort((a, b) => a[1].pct - b[1].pct)
    .map(([skill]) => skill);
  return { score, correct, total, passMark, passed: total > 0 && score >= passMark, perQuestion, perModule, perSkill, testedOut, weakSkills };
}

/** Milliseconds until a pre-assessment can be retaken, given the learner's earlier attempts. 0 = allowed now. */
export function retakeWaitMs(attempts, now = Date.now()) {
  const last = attempts.reduce((latest, attempt) => Math.max(latest, Number(attempt.startedAt) || 0), 0);
  if (!last) return 0;
  return Math.max(0, RETAKE_MS - (now - last));
}
