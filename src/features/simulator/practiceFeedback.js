// Interview quick-practice feedback (PLAN §3.3 "Quick Practice").
// An honest automatic checklist, not a grade and not a human review. It replaces the old canned praise
// that said "Great job" whatever was written. AI feedback can replace it later (DECISIONS D44).

const has = (text, words) => words.some((word) => text.includes(word));

const CHECKS = {
  "Technical Screening": [
    { text: "Your answer contains code, not only prose", test: (t) => /[{}();=]|=>|def |function |return /.test(t) },
    { text: "It returns or prints a result", test: (t) => has(t, ["return", "print", "console.log", "cout", "system.out"]) },
    { text: "You handle an edge case (empty input, zero, null, bounds)", test: (t) => has(t, ["empty", "null", "none", "== 0", "=== 0", "length", "len(", "edge", "if not", "undefined"]) },
    { text: "You mention time or space complexity", test: (t) => /o\([^)]*\)|complexity|linear|logarithmic/.test(t) },
  ],
  "System Design": [
    { text: "You name the main components (API, database, cache, queue…)", test: (t) => [["api", "server", "service"], ["database", "db", "sql", "store"], ["cache", "redis", "cdn"], ["queue", "kafka", "worker"]].filter((group) => has(t, group)).length >= 2 },
    { text: "You talk about scaling (load balancer, replicas, sharding)", test: (t) => has(t, ["scale", "scaling", "load balancer", "replica", "shard", "partition", "horizontal"]) },
    { text: "You cover failure (retries, redundancy, backups)", test: (t) => has(t, ["fail", "retry", "redundan", "backup", "fault", "fallback"]) },
    { text: "You state an assumption or a number (users, requests per second)", test: (t) => /\d/.test(t) && has(t, ["user", "request", "rps", "qps", "per second", "daily", "million", "lakh", "thousand"]) },
  ],
  "Behavioral Interview": [
    { text: "Situation: you set the scene", test: (t) => has(t, ["when i", "at my", "during", "in my", "while", "situation", "project"]) },
    { text: "Action: you say what *you* did, with “I”", test: (t) => (t.match(/\bi\b/g) || []).length >= 3 },
    { text: "Result: you share an outcome", test: (t) => has(t, ["result", "outcome", "finally", "as a result", "learned", "learnt", "improved", "reduced", "increased", "%"]) },
    { text: "Enough detail (about 80 words or more)", test: (t) => t.split(/\s+/).filter(Boolean).length >= 80 },
  ],
};

export const MIN_WORDS = 15;

/**
 * @returns {{points: {ok: boolean, text: string}[], met: number, total: number, summary: string, tooShort: boolean}}
 */
export function practiceFeedback(round, answer) {
  const text = String(answer || "").toLowerCase();
  const words = text.split(/\s+/).filter(Boolean).length;
  const checks = CHECKS[round] || [];
  const points = checks.map((check) => ({ ok: check.test(text), text: check.text }));
  const met = points.filter((point) => point.ok).length;
  const tooShort = words < MIN_WORDS && round !== "Technical Screening";
  let summary;
  if (tooShort) summary = `This answer has ${words} word${words === 1 ? "" : "s"}. Write a fuller answer to get useful feedback.`;
  else if (met === checks.length) summary = "Your answer covers everything on this checklist.";
  else summary = `Your answer covers ${met} of ${checks.length} things interviewers usually look for. Work on the unticked ones.`;
  return { points, met, total: checks.length, summary, tooShort };
}
