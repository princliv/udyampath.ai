// End-to-end Job Simulator check against the emulators (PLAN §3.3, specialfeature2.png).
// Run: npm run test:simulator

import { readFileSync } from "node:fs";
import { initializeApp as initClient } from "firebase/app";
import { connectAuthEmulator, createUserWithEmailAndPassword, getAuth } from "firebase/auth";
import { connectFirestoreEmulator, doc, getDoc, getFirestore } from "firebase/firestore";
import { connectFunctionsEmulator, getFunctions, httpsCallable } from "firebase/functions";
import { initializeApp as initAdmin } from "firebase-admin/app";
import { getFirestore as adminDb } from "firebase-admin/firestore";

const projectId = "demo-udyam";
process.env.FIRESTORE_EMULATOR_HOST ||= "127.0.0.1:8080";
process.env.FIREBASE_AUTH_EMULATOR_HOST ||= "127.0.0.1:9099";
initAdmin({ projectId });
const keys = JSON.parse(readFileSync(new URL("../functions/data/simulatorKeys.json", import.meta.url), "utf8"));

function client(name) {
  const app = initClient({ apiKey: "demo-key", projectId, authDomain: `${projectId}.firebaseapp.com` }, name);
  const auth = getAuth(app);
  connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true });
  const db = getFirestore(app);
  connectFirestoreEmulator(db, "127.0.0.1", 8080);
  const fns = getFunctions(app);
  connectFunctionsEmulator(fns, "127.0.0.1", 5001);
  return { auth, db, call: (fn, data) => httpsCallable(fns, fn)(data).then((r) => r.data) };
}

let failures = 0;
function check(name, ok, detail = "") {
  console.log(`${ok ? "ok" : "FAILED"} ${name}${detail ? ` — ${detail}` : ""}`);
  if (!ok) failures += 1;
}
async function errorCode(promise) {
  try {
    await promise;
    return "none";
  } catch (error) {
    return error.code;
  }
}

const stamp = Date.now();
const learner = client("sim-learner");
const { user } = await createUserWithEmailAndPassword(learner.auth, `sim${stamp}@test.dev`, "secret123");
const uid = user.uid;

// Locked until the specialization certificate exists
const locked = await learner.call("simulatorState", { trackId: "data-analyst" });
check("the track is locked without a certificate", locked.unlocked === false && locked.run === null);
check("starting a locked track is refused", (await errorCode(learner.call("simulatorStart", { trackId: "data-analyst" }))) === "functions/permission-denied");

await adminDb().collection("certificates").add({ uid, kind: "specialization", refId: "data-science", title: "Data Science", issuedAt: stamp });
const open = await learner.call("simulatorState", { trackId: "data-analyst" });
check("a Data Science certificate unlocks the track", open.unlocked === true);

// Task 1: wrong answer → needs rework with lesson links → new variant
let { run } = await learner.call("simulatorStart", { trackId: "data-analyst" });
check("the first task is assigned with a 48h deadline", run.state === "task_assigned" && run.currentTaskId === "clean-sales" && run.dueAt - run.assignedAt === 48 * 3600 * 1000);
const firstVariant = run.variant;
let result = await learner.call("simulatorSubmit", { trackId: "data-analyst", answers: { rows: 8, revenue: 1, top: "Grocery" } });
check("a wrong submission needs rework", result.run.state === "needs_rework" && result.grade.passed === false);
check("feedback links each failed check to a lesson", result.grade.failedChecks.every((item) => item.moduleRef?.courseKey && item.message), result.grade.failedChecks.map((item) => item.moduleRef.label).join(" | "));
({ run } = await learner.call("simulatorStart", { trackId: "data-analyst" }));
check("the retry comes back as a different variant", run.variant !== firstVariant, `${firstVariant} → ${run.variant}`);

// Pass every task
const order = keys["data-analyst"].order.map((task) => task.id);
for (const taskId of order) {
  const answers = keys["data-analyst"].tasks[taskId].variants[run.variant];
  result = await learner.call("simulatorSubmit", { trackId: "data-analyst", answers });
  check(`${taskId} passes with the right answers`, result.grade.passed && result.grade.score === 100);
  run = result.run;
}
check("all tasks done → completed with a badge", run.state === "completed" && Boolean(run.badgeId));

const anon = client("sim-anon");
const badge = await getDoc(doc(anon.db, "badges", run.badgeId));
check("anyone can verify the badge", badge.exists() && badge.data().field === "Data Science" && badge.data().evidence.length === order.length);
check("badge evidence names each task", badge.data().evidence.every((item) => typeof item.title === "string" && item.title.length > 3), badge.data().evidence.map((item) => item.title).join(" | "));
const stored = await getDoc(doc(learner.db, "simulatorRuns", `${uid}_data-analyst`));
check("the learner can read their run", stored.exists() && stored.data().state === "completed");

// Missed deadline → back to training
await adminDb().collection("certificates").add({ uid, kind: "specialization", refId: "artificial-intelligence", title: "AI", issuedAt: stamp });
({ run } = await learner.call("simulatorStart", { trackId: "ml-engineer" }));
await adminDb().doc(`simulatorRuns/${uid}_ml-engineer`).set({ dueAt: Date.now() - 1000 }, { merge: true });
check("submitting after the deadline is refused", (await errorCode(learner.call("simulatorSubmit", { trackId: "ml-engineer", answers: {} }))) === "functions/deadline-exceeded");
const after = await learner.call("simulatorState", { trackId: "ml-engineer" });
check("a missed deadline sends the learner back to training", after.run.state === "training" && after.run.lastFeedback.kind === "missed");
const again = await learner.call("simulatorStart", { trackId: "ml-engineer" });
check("the task can be taken again with a fresh deadline", again.run.state === "task_assigned" && again.run.dueAt > Date.now());

console.log(failures ? `\n${failures} check(s) failed` : "\nsimulator e2e ok");
process.exit(failures ? 1 : 0);
