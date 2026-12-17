import { describe, expect, test } from "vitest";
import { gradeAttempt, preBankSize, publicQuestion, retakeWaitMs, RETAKE_MS, selectQuestions, shuffleOptions } from "./grade";

const banks = [
  { id: "q1", courseId: "*", usage: "quiz", prompt: "One", options: ["a", "b"], correct: 0, explanation: "a" },
  { id: "q2", courseId: "java", usage: "quiz", prompt: "Two", options: ["a", "b"], correct: 1, explanation: "b" },
  { id: "f1", courseId: "*", usage: "final", prompt: "Final", options: ["a"], correct: 0, explanation: "a" },
  { id: "p*", courseId: "*", usage: "pre", prompt: "Generic", options: ["a"], correct: 0 },
];

const preBank = Array.from({ length: 10 }, (_, index) => ({
  id: `ml-${index}`,
  courseId: "machine-learning-fundamentals",
  usage: "pre",
  moduleId: index < 5 ? "ml-m1" : "ml-m2",
  moduleTitle: index < 5 ? "Supervised learning" : "Model evaluation",
  skillTag: index < 5 ? "Supervised learning" : "Model evaluation",
  prompt: `Q${index}`,
  options: ["a", "b"],
  correct: 0,
}));

describe("assessment grading", () => {
  test("prefers course questions and hides the answer key", () => {
    const chosen = selectQuestions(banks, { courseId: "java", kind: "quiz" });
    expect(chosen.map((question) => question.id)).toEqual(["q2"]);
    expect(publicQuestion(chosen[0])).toEqual({ id: "q2", prompt: "Two", options: ["a", "b"] });
  });

  test("scores on the server and passes at 70", () => {
    const result = gradeAttempt(banks.slice(0, 2), { q1: 0, q2: 0 });
    expect(result).toMatchObject({ score: 50, correct: 1, total: 2, passed: false });
    expect(gradeAttempt(banks.slice(0, 1), { q1: 0 }).passed).toBe(true);
  });

  test("an empty paper never passes", () => {
    expect(gradeAttempt([], {}).passed).toBe(false);
  });
});

describe("pre-assessment", () => {
  test("never falls back to generic questions", () => {
    expect(selectQuestions(banks, { courseId: "java", kind: "pre" })).toEqual([]);
    expect(preBankSize(banks, "java")).toBe(0);
  });

  test("needs a course bank of at least 6 and draws 8 distinct questions", () => {
    expect(selectQuestions(preBank.slice(0, 5), { courseId: "machine-learning-fundamentals", kind: "pre" })).toEqual([]);
    const chosen = selectQuestions(preBank, { courseId: "machine-learning-fundamentals", kind: "pre", random: () => 0.3 });
    expect(chosen).toHaveLength(8);
    expect(new Set(chosen.map((question) => question.id)).size).toBe(8);
  });

  test("reports per-module scores, tested-out modules and weak skills", () => {
    const answers = Object.fromEntries(preBank.map((question, index) => [question.id, index < 5 ? 0 : index < 7 ? 0 : 1]));
    const result = gradeAttempt(preBank, answers);
    expect(result.score).toBe(70);
    expect(result.passed).toBe(true);
    expect(result.perModule["ml-m1"]).toMatchObject({ correct: 5, total: 5, pct: 100, label: "Supervised learning" });
    expect(result.perModule["ml-m2"]).toMatchObject({ correct: 2, total: 5, pct: 40 });
    expect(result.testedOut).toEqual(["ml-m1"]);
    expect(result.weakSkills).toEqual(["Model evaluation"]);
  });

  test("shuffles options per attempt and keeps the answer key on the same text", () => {
    const question = { id: "x", options: ["right", "w1", "w2", "w3"], correct: 0 };
    let seed = 0.9;
    const random = () => {
      seed = (seed * 7.3) % 1;
      return seed;
    };
    const moved = shuffleOptions(question, random);
    expect(moved.options[moved.correct]).toBe("right");
    expect([...moved.options].sort()).toEqual([...question.options].sort());
    const chosen = selectQuestions(preBank, { courseId: "machine-learning-fundamentals", kind: "pre", random });
    for (const item of chosen) {
      expect(item.options[item.correct]).toBe("a");
    }
  });

  test("respects a course pass mark", () => {
    const answers = Object.fromEntries(preBank.map((question, index) => [question.id, index < 7 ? 0 : 1]));
    expect(gradeAttempt(preBank, answers, { passMark: 75 }).passed).toBe(false);
  });

  test("allows one attempt per 7 days", () => {
    const now = 10 * RETAKE_MS;
    expect(retakeWaitMs([], now)).toBe(0);
    expect(retakeWaitMs([{ startedAt: now - 1000 }], now)).toBe(RETAKE_MS - 1000);
    expect(retakeWaitMs([{ startedAt: now - RETAKE_MS }], now)).toBe(0);
  });
});
