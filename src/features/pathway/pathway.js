// Hybrid Pathway logic (PLAN §3.1). Pure functions only: no Firebase, no React.
// The page reads plan, credits, claims and enrollments from Firestore and passes them in.

import { slugify } from "../learn/catalog";

/** @typedef {"required"|"in_progress"|"completed"|"credited_test"|"credited_credential"|"pending_verification"} PathwayStatus */

export const STATUS = {
  required: "required",
  inProgress: "in_progress",
  completed: "completed",
  creditedTest: "credited_test",
  creditedCredential: "credited_credential",
  pending: "pending_verification",
};

export const PASS_MARK = 70;
export const TESTED_OUT_MARK = 80;
export const RETAKE_DAYS = 7;

const CREDITED = new Set([STATUS.creditedTest, STATUS.creditedCredential]);
const DONE = new Set([STATUS.completed, ...CREDITED]);

/** Stable key for a course inside a specialization. Same course name = same key in every specialization. */
export function courseKey(name) {
  return slugify(name);
}

export function parseWeeks(label) {
  const text = String(label || "").toLowerCase();
  const amount = Number(text.match(/(\d+(?:\.\d+)?)/)?.[1] || 0);
  if (!amount) return 0;
  if (text.includes("month")) return amount * 4;
  if (text.includes("day")) return Math.round((amount / 7) * 10) / 10;
  return amount;
}

export function planId(uid, specId) {
  return `${uid}_${specId}`;
}

export function creditId(uid, key) {
  return `${uid}_${key}`;
}

function normal(value) {
  return String(value || "").trim().toLowerCase();
}

function findEnrollment(enrollments, course) {
  return enrollments.find(
    (item) => normal(item.courseTitle) === normal(course.name) || item.courseId === course.key,
  );
}

function latestClaim(claims, key) {
  return claims
    .filter((claim) => claim.courseKey === key)
    .sort((a, b) => Number(b.createdAt || 0) - Number(a.createdAt || 0))[0] || null;
}

/**
 * Works out the status of every course in a specialization.
 * Order of precedence: credited > completed > pending review > in progress > required.
 *
 * @param {{name: string, courses?: Array<{name: string, duration?: string, description?: string}>}} spec
 * @param {{plan?: object|null, credits?: object[], claims?: object[], enrollments?: object[]}} data
 */
export function buildPathway(spec, { plan = null, credits = [], claims = [], enrollments = [] } = {}) {
  return (spec?.courses || []).map((raw, index) => {
    const key = courseKey(raw.name);
    const course = {
      key,
      order: index + 1,
      name: raw.name,
      description: raw.description || "",
      durationWeeks: parseWeeks(raw.duration),
      claimedSource: plan?.known?.[key]?.source || null,
    };
    const credit = credits.find((item) => item.courseKey === key);
    const claim = latestClaim(claims, key);
    const enrollment = findEnrollment(enrollments, course);

    if (credit?.method === "test") {
      return { ...course, status: STATUS.creditedTest, credit, claim };
    }
    if (credit?.method === "credential") {
      return { ...course, status: STATUS.creditedCredential, credit, claim };
    }
    if (enrollment && Number(enrollment.progressPct) >= 100 && enrollment.passedFinal === true) {
      return { ...course, status: STATUS.completed, enrollment, claim };
    }
    if (claim?.status === "pending") {
      return { ...course, status: STATUS.pending, claim };
    }
    if (enrollment) {
      return { ...course, status: STATUS.inProgress, enrollment, claim };
    }
    return {
      ...course,
      status: STATUS.required,
      claim,
      rejectedReason: claim?.status === "rejected" ? claim.reason || "The credential could not be verified." : "",
    };
  });
}

export function isCredited(status) {
  return CREDITED.has(status);
}

export function isDone(status) {
  return DONE.has(status);
}

export function weeksSaved(items) {
  const total = items.filter((item) => isCredited(item.status)).reduce((sum, item) => sum + item.durationWeeks, 0);
  return Math.round(total * 10) / 10;
}

export function totalWeeks(items) {
  return Math.round(items.reduce((sum, item) => sum + item.durationWeeks, 0) * 10) / 10;
}

export function certificateEligibility(items) {
  const remaining = items.filter((item) => !isDone(item.status));
  const credited = items.filter((item) => isCredited(item.status));
  return {
    eligible: items.length > 0 && remaining.length === 0,
    doneCount: items.length - remaining.length,
    creditedCount: credited.length,
    total: items.length,
    remaining: remaining.map((item) => item.name),
    creditedKeys: credited.map((item) => item.key),
  };
}

/** Honest certificate line, e.g. "2 of 4 courses credited via prior learning". Empty when nothing was credited. */
export function creditWording(items) {
  const credited = items.filter((item) => isCredited(item.status)).length;
  if (!credited) return "";
  return `${credited} of ${items.length} course${items.length === 1 ? "" : "s"} credited via prior learning`;
}

/** The next thing to do, so the page can always show one clear call to action. */
export function nextStep(items) {
  const active = items.find((item) => item.status === STATUS.inProgress);
  if (active) return { kind: "continue", course: active };
  const open = items.find((item) => item.status === STATUS.required);
  if (open) return { kind: "start", course: open };
  const pending = items.find((item) => item.status === STATUS.pending);
  if (pending) return { kind: "wait", course: pending };
  return items.length ? { kind: "certificate", course: null } : { kind: "none", course: null };
}

/** Days left before a pre-assessment can be retaken, or 0 if it can be taken now. */
export function retakeDaysLeft(lastAttemptAt, now = Date.now()) {
  if (!lastAttemptAt) return 0;
  const waitMs = RETAKE_DAYS * 24 * 60 * 60 * 1000 - (now - Number(lastAttemptAt));
  return waitMs > 0 ? Math.ceil(waitMs / (24 * 60 * 60 * 1000)) : 0;
}

/** Module IDs where the learner scored at least TESTED_OUT_MARK, from a graded result's perModule map. */
export function testedOutModules(perModule = {}) {
  return Object.entries(perModule)
    .filter(([, value]) => value.total > 0 && value.pct >= TESTED_OUT_MARK)
    .map(([moduleId]) => moduleId);
}

/** Skill tags under the pass mark, weakest first. Used for "focus on these" suggestions after a test. */
export function weakSkills(perSkill = {}) {
  return Object.entries(perSkill)
    .filter(([, value]) => value.total > 0 && value.pct < PASS_MARK)
    .sort((a, b) => a[1].pct - b[1].pct)
    .map(([skill]) => skill);
}
