import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";
import functions from "firebase-functions/v1";
import { onCall, HttpsError } from "firebase-functions/v2/https";
import { onSchedule } from "firebase-functions/v2/scheduler";
import { getStorage } from "firebase-admin/storage";
import { gradeAttempt, preBankSize, PRE_MIN_BANK, publicQuestion, retakeWaitMs, selectQuestions } from "./grade.js";
import { buildCertificatePdf, courseReady, slugify, specializationGaps } from "./certificate.js";
import { assign, badgeEvidence, dueReminder, expire, gradeTask, markReminded, newRun, submit, trackFromKeys } from "./simulator.js";

const dataDir = join(dirname(fileURLToPath(import.meta.url)), "data");
const readJson = (file) => JSON.parse(readFileSync(join(dataDir, file), "utf8"));
// Generic quiz/final/placement questions plus course-specific pre-assessment banks.
const questionBanks = [...readJson("questionBanks.json"), ...readJson("preAssessments.json")];

async function preAttempts(db, uid, courseId) {
  const snap = await db.collection("assessmentAttempts").where("uid", "==", uid).get();
  return snap.docs.map((item) => item.data()).filter((item) => item.kind === "pre" && item.courseId === courseId);
}

initializeApp();

export const onUserCreate = functions.auth.user().onCreate(async (user) => {
  await getFirestore()
    .doc(`users/${user.uid}`)
    .set({ email: user.email || "", role: "learner" }, { merge: true });
  const existing = (await getAuth().getUser(user.uid)).customClaims || {};
  if (existing.role === "admin" || existing.recruiterStatus === "approved") return;
  await getAuth().setCustomUserClaims(user.uid, { ...existing, role: "learner" });
});

export const approveRecruiter = onCall(async (request) => {
  if (request.auth?.token?.admin !== true) {
    throw new HttpsError("permission-denied", "Admin only.");
  }
  const uid = request.data?.uid;
  if (!uid) throw new HttpsError("invalid-argument", "uid is required.");
  await getFirestore().doc(`users/${uid}`).set({ role: "recruiter", recruiterStatus: "approved" }, { merge: true });
  const user = await getAuth().getUser(uid);
  await getAuth().setCustomUserClaims(uid, {
    ...(user.customClaims || {}),
    role: "recruiter",
    recruiterStatus: "approved",
  });
  return { ok: true };
});

const KINDS = ["pre", "quiz", "final", "placement"];

export const startAssessment = onCall(async (request) => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Sign in required.");
  const courseId = String(request.data?.courseId || "");
  const kind = String(request.data?.kind || "");
  if (!courseId || !KINDS.includes(kind)) {
    throw new HttpsError("invalid-argument", "courseId and kind are required.");
  }
  const db = getFirestore();
  if (kind === "pre") {
    const credit = await db.doc(`pathwayCredits/${request.auth.uid}_${courseId}`).get();
    if (credit.exists) throw new HttpsError("already-exists", "This course is already credited.");
    const waitMs = retakeWaitMs(await preAttempts(db, request.auth.uid, courseId));
    if (waitMs > 0) {
      const days = Math.ceil(waitMs / (24 * 60 * 60 * 1000));
      throw new HttpsError("resource-exhausted", `You can retake this test in ${days} day${days === 1 ? "" : "s"}.`);
    }
  }
  const questions = selectQuestions(questionBanks, { courseId, kind });
  if (!questions.length) throw new HttpsError("failed-precondition", "No questions for this test.");
  const attempt = db.collection("assessmentAttempts").doc();
  const expiresAt = Date.now() + 30 * 60 * 1000;
  await attempt.set({
    uid: request.auth.uid,
    courseId,
    kind,
    questions,
    startedAt: Date.now(),
    expiresAt,
    submittedAt: null,
  });
  return {
    attemptId: attempt.id,
    expiresAt,
    questions: questions.map(publicQuestion),
  };
});

export const submitAssessment = onCall(async (request) => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Sign in required.");
  const attemptId = String(request.data?.attemptId || "");
  if (!attemptId) throw new HttpsError("invalid-argument", "attemptId is required.");
  const ref = getFirestore().doc(`assessmentAttempts/${attemptId}`);
  const snap = await ref.get();
  if (!snap.exists) throw new HttpsError("not-found", "Attempt not found.");
  const attempt = snap.data();
  if (attempt.uid !== request.auth.uid) throw new HttpsError("permission-denied", "Not your attempt.");
  if (attempt.submittedAt) throw new HttpsError("failed-precondition", "Already submitted.");
  if (Date.now() > attempt.expiresAt) throw new HttpsError("deadline-exceeded", "Attempt expired.");
  const result = gradeAttempt(attempt.questions, request.data?.answers || {});
  const { perQuestion, ...summary } = result;
  const proctor = request.data?.proctor || {};
  await ref.set(
    {
      submittedAt: Date.now(),
      score: result.score,
      passed: result.passed,
      perModule: summary.perModule,
      testedOut: summary.testedOut,
      weakSkills: summary.weakSkills,
      proctor: {
        faceMissingSec: Number(proctor.faceMissingSec || 0),
        tabSwitches: Number(proctor.tabSwitches || 0),
      },
    },
    { merge: true },
  );
  if (attempt.kind === "final" && result.passed) {
    const enrollment = getFirestore().doc(`enrollments/${request.auth.uid}_${attempt.courseId}`);
    const existing = await enrollment.get();
    if (existing.exists) await enrollment.set({ passedFinal: true }, { merge: true });
  }
  if (attempt.kind === "pre" && result.passed) {
    await getFirestore()
      .doc(`pathwayCredits/${request.auth.uid}_${attempt.courseId}`)
      .set({
        uid: request.auth.uid,
        courseKey: attempt.courseId,
        method: "test",
        score: result.score,
        attemptId,
        testedOut: result.testedOut,
        creditedAt: Date.now(),
      });
  }
  return { ...summary, perQuestion };
});

// Which pathway courses have a pre-assessment, and when each can be taken again.
export const preAssessmentStatus = onCall(async (request) => {
  const courseIds = (Array.isArray(request.data?.courseIds) ? request.data.courseIds : []).map(String).slice(0, 20);
  const db = getFirestore();
  const status = {};
  for (const courseId of courseIds) {
    const available = preBankSize(questionBanks, courseId) >= PRE_MIN_BANK;
    let retakeInMs = 0;
    let lastScore = null;
    if (available && request.auth) {
      const attempts = await preAttempts(db, request.auth.uid, courseId);
      retakeInMs = retakeWaitMs(attempts);
      const graded = attempts.filter((item) => item.submittedAt).sort((a, b) => b.submittedAt - a.submittedAt)[0];
      lastScore = graded ? graded.score : null;
    }
    status[courseId] = { available, retakeInMs, lastScore };
  }
  return status;
});

function recipientName(userData, token) {
  const joined = [userData.firstName, userData.lastName].filter(Boolean).join(" ");
  return userData.displayName || joined || token.name || token.email || "UdyamPath learner";
}

export const issueCertificate = onCall(async (request) => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Sign in required.");
  const kind = String(request.data?.kind || "");
  const refId = String(request.data?.refId || "");
  if (!refId || !["course", "specialization"].includes(kind)) {
    throw new HttpsError("invalid-argument", "kind and refId are required.");
  }
  const db = getFirestore();
  const uid = request.auth.uid;
  const userSnap = await db.doc(`users/${uid}`).get();
  const name = recipientName(userSnap.data() || {}, request.auth.token || {});
  const owned = await db.collection("certificates").where("uid", "==", uid).get();
  const existing = owned.docs.find((item) => item.data().kind === kind && item.data().refId === refId);
  if (existing) return { id: existing.id, already: true, ...existing.data() };

  if (kind === "course") {
    const enrollmentSnap = await db.doc(`enrollments/${uid}_${refId}`).get();
    const enrollment = enrollmentSnap.data();
    if (!courseReady(enrollment)) {
      throw new HttpsError("failed-precondition", "Finish every lesson and pass the final test first.");
    }
    return saveCertificate({ db, uid, kind, refId, name, title: enrollment.courseTitle || refId });
  }

  const specs = JSON.parse(
    readFileSync(join(dirname(fileURLToPath(import.meta.url)), "..", "public", "specializations.json"), "utf8"),
  ).specializations;
  const spec = specs.find((item) => slugify(item.name) === refId || String(item.id) === refId);
  if (!spec) throw new HttpsError("not-found", "Specialization not found.");
  const enrolled = await db.collection("enrollments").where("uid", "==", uid).get();
  const completed = enrolled.docs
    .map((item) => item.data())
    .filter((item) => Number(item.progressPct) >= 100 && item.passedFinal === true);
  const courseNames = (spec.courses || []).map((course) => course.name);
  const credits = await db.collection("pathwayCredits").where("uid", "==", uid).get();
  const creditedKeys = credits.docs
    .map((item) => item.data().courseKey)
    .filter((key) => courseNames.some((courseName) => slugify(courseName) === key));
  const gaps = specializationGaps(courseNames, {
    titles: completed.map((item) => item.courseTitle),
    ids: [...completed.map((item) => item.courseId), ...creditedKeys],
  });
  if (gaps.length) {
    throw new HttpsError("failed-precondition", `Still open: ${gaps.slice(0, 4).join(", ")}`);
  }
  const note = creditedKeys.length
    ? `${creditedKeys.length} of ${courseNames.length} courses credited via prior learning`
    : "";
  return saveCertificate({ db, uid, kind, refId, name, title: spec.name, creditedCourseIds: creditedKeys, note });
});

async function saveCertificate({ db, uid, kind, refId, name, title, creditedCourseIds = [], note = "" }) {
  const issuedAt = Date.now();
  const ref = db.collection("certificates").doc();
  const pdfPath = `certificates/${ref.id}.pdf`;
  const bytes = await buildCertificatePdf({
    recipientName: name,
    title,
    certificateId: ref.id,
    issuedAt,
    note,
  });
  await getStorage().bucket().file(pdfPath).save(Buffer.from(bytes), { contentType: "application/pdf" });
  const record = {
    uid,
    kind,
    refId,
    title,
    recipientName: name,
    issuedAt,
    pdfPath,
    creditedCourseIds,
    note,
  };
  await ref.set(record);
  if (kind === "course") {
    await db.doc(`enrollments/${uid}_${refId}`).set({ certificateId: ref.id }, { merge: true });
  }
  return { id: ref.id, already: false, ...record };
}

/* ---------------- Job Simulator (PLAN §3.3) ---------------- */

const simulatorKeys = readJson("simulatorKeys.json");

function simulatorTrack(trackId) {
  const key = simulatorKeys[trackId];
  if (!key) throw new HttpsError("not-found", "Unknown simulator track.");
  return { key, track: trackFromKeys(key, trackId) };
}

// The specialization certificate for the track's field unlocks it. Admins can open any track to review content.
async function simulatorUnlock(db, auth, specId) {
  if (auth.token?.admin === true) return { unlocked: true, certificateId: null, viaAdmin: true };
  const owned = await db.collection("certificates").where("uid", "==", auth.uid).get();
  const cert = owned.docs.find((item) => item.data().kind === "specialization" && item.data().refId === specId);
  return { unlocked: Boolean(cert), certificateId: cert?.id || null, viaAdmin: false };
}

function runRef(db, uid, trackId) {
  return db.doc(`simulatorRuns/${uid}_${trackId}`);
}

async function loadRun(db, uid, trackId, now) {
  const ref = runRef(db, uid, trackId);
  const snap = await ref.get();
  if (!snap.exists) return { ref, run: null };
  const stored = snap.data();
  const run = expire(stored, now);
  if (run !== stored) await ref.set(run);
  return { ref, run };
}

export const simulatorState = onCall(async (request) => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Sign in required.");
  const trackId = String(request.data?.trackId || "");
  const { key } = simulatorTrack(trackId);
  const db = getFirestore();
  const access = await simulatorUnlock(db, request.auth, key.specId);
  const { run } = await loadRun(db, request.auth.uid, trackId, Date.now());
  return { ...access, run, serverNow: Date.now() };
});

export const simulatorStart = onCall(async (request) => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Sign in required.");
  const trackId = String(request.data?.trackId || "");
  const { key, track } = simulatorTrack(trackId);
  const db = getFirestore();
  const access = await simulatorUnlock(db, request.auth, key.specId);
  if (!access.unlocked) throw new HttpsError("permission-denied", `Earn the ${key.field} specialization certificate to unlock this simulator.`);
  const now = Date.now();
  const loaded = await loadRun(db, request.auth.uid, trackId, now);
  const current = loaded.run || newRun({ uid: request.auth.uid, trackId, now });
  if (current.state === "task_assigned") return { run: current, serverNow: now };
  if (current.state === "completed") throw new HttpsError("failed-precondition", "You've finished this track.");
  const run = assign(current, track, now);
  await loaded.ref.set(run);
  return { run, serverNow: now };
});

export const simulatorSubmit = onCall(async (request) => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Sign in required.");
  const trackId = String(request.data?.trackId || "");
  const { key, track } = simulatorTrack(trackId);
  const db = getFirestore();
  const now = Date.now();
  const { ref, run } = await loadRun(db, request.auth.uid, trackId, now);
  if (!run) throw new HttpsError("failed-precondition", "Start the simulator first.");
  if (run.lastFeedback?.kind === "missed" && run.state === "training") {
    throw new HttpsError("deadline-exceeded", "The deadline passed. Review the training, then take the task again.");
  }
  if (run.state !== "task_assigned") throw new HttpsError("failed-precondition", "There's no open task.");
  const answers = request.data?.answers && typeof request.data.answers === "object" ? request.data.answers : {};
  const taskId = run.currentTaskId;
  const grade = gradeTask(key.tasks[taskId], run.variant, answers);
  let next = submit(run, track, grade, now);
  await db.collection("simulatorSubmissions").add({
    uid: request.auth.uid,
    runId: ref.id,
    trackId,
    taskId,
    variant: run.variant,
    payload: { answers: Object.fromEntries(Object.entries(answers).slice(0, 20).map(([k, v]) => [String(k).slice(0, 40), String(v).slice(0, 200)])) },
    submittedAt: now,
    grade,
    gradedBy: "auto",
  });
  if (next.state === "completed" && !next.badgeId) {
    const userSnap = await db.doc(`users/${request.auth.uid}`).get();
    const badgeRef = db.collection("badges").doc();
    await badgeRef.set({
      uid: request.auth.uid,
      trackId,
      field: key.field,
      title: key.title,
      company: key.company,
      level: "Junior",
      recipientName: recipientName(userSnap.data() || {}, request.auth.token || {}),
      issuedAt: now,
      evidence: badgeEvidence(next, Object.fromEntries(key.order.map((task) => [task.id, task.title]))),
    });
    next = { ...next, badgeId: badgeRef.id };
  }
  await ref.set(next);
  return { grade, run: next, serverNow: now };
});

// Hourly sweep: records missed deadlines (reads also expire lazily) and sends the 24 h / 2 h reminders.
export const expireOverdueTasks = onSchedule("every 60 minutes", async () => {
  await sweepSimulatorRuns(getFirestore(), Date.now());
});

async function sweepSimulatorRuns(db, now) {
  const open = await db.collection("simulatorRuns").where("state", "==", "task_assigned").get();
  let expired = 0;
  let reminded = 0;
  for (const item of open.docs) {
    const run = item.data();
    const after = expire(run, now);
    if (after !== run) {
      await item.ref.set(after);
      expired += 1;
      continue;
    }
    const mark = dueReminder(run, now);
    if (!mark) continue;
    const key = simulatorKeys[run.trackId];
    await db.collection(`notifications/${run.uid}/items`).add({
      type: "simulator-deadline",
      title: mark === "2h" ? "Less than 2 hours left on your task" : "Your simulator task is due tomorrow",
      body: `${key?.title || "Simulator"} at ${key?.company || ""}: submit before ${new Date(run.dueAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}.`,
      link: `/simulator/${run.trackId}`,
      read: false,
      createdAt: now,
    });
    await item.ref.set(markReminded(run, mark));
    reminded += 1;
  }
  return { expired, reminded };
}
