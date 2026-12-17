// End-to-end Hybrid Pathway check against the emulators (auth, firestore, functions).
// Run: npm run test:pathway
// Covers every branch of specialfeature1.png: test pass, test fail + cooldown, credential approve and reject.

import { initializeApp as initClient } from "firebase/app";
import { connectAuthEmulator, createUserWithEmailAndPassword, getAuth, signInWithEmailAndPassword } from "firebase/auth";
import { collection, connectFirestoreEmulator, doc, getDoc, getDocs, getFirestore, query, setDoc, where, writeBatch } from "firebase/firestore";
import { connectFunctionsEmulator, getFunctions, httpsCallable } from "firebase/functions";
import { initializeApp as initAdmin } from "firebase-admin/app";
import { getAuth as adminAuth } from "firebase-admin/auth";
import { getFirestore as adminDb } from "firebase-admin/firestore";

const projectId = "demo-udyam";
process.env.FIRESTORE_EMULATOR_HOST ||= "127.0.0.1:8080";
process.env.FIREBASE_AUTH_EMULATOR_HOST ||= "127.0.0.1:9099";

initAdmin({ projectId });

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

async function expectError(promise, code) {
  try {
    await promise;
    return "no error";
  } catch (error) {
    return error.code === `functions/${code}` ? true : `${error.code}: ${error.message}`;
  }
}

async function answerKey(attemptId) {
  const snap = await adminDb().doc(`assessmentAttempts/${attemptId}`).get();
  return Object.fromEntries(snap.data().questions.map((q) => [q.id, q.correct]));
}

const stamp = Date.now();
const learner = client("learner");
const { user } = await createUserWithEmailAndPassword(learner.auth, `learner${stamp}@test.dev`, "secret123");
const uid = user.uid;

// Plan
await setDoc(doc(learner.db, "pathwayPlans", `${uid}_artificial-intelligence`), {
  uid,
  specId: "artificial-intelligence",
  specName: "Artificial Intelligence",
  hasPriorKnowledge: true,
  known: { "computer-vision": { source: "coursera" }, "natural-language-processing": { source: "udemy" }, "deep-learning-with-tensorflow": { source: "institution" } },
  createdAt: stamp,
  updatedAt: stamp,
});
check("learner saves a plan", true);

const status = await learner.call("preAssessmentStatus", { courseIds: ["computer-vision", "ethical-hacking"] });
check("a course with a bank has a test", status["computer-vision"].available === true);
check("a course without a bank has no test", status["ethical-hacking"].available === false);

// Branch: platform → test → pass
const cv = await learner.call("startAssessment", { courseId: "computer-vision", kind: "pre" });
check("pre-assessment draws 8 questions", cv.questions.length === 8, `${cv.questions.length}`);
check("the answer key is not sent to the client", cv.questions.every((q) => !("correct" in q)));
const pass = await learner.call("submitAssessment", { attemptId: cv.attemptId, answers: await answerKey(cv.attemptId) });
check("all-correct answers pass", pass.passed === true && pass.score === 100);
check("per-module breakdown is returned", Object.keys(pass.perModule).length >= 2, Object.keys(pass.perModule).join(","));
const credit = await getDoc(doc(learner.db, "pathwayCredits", `${uid}_computer-vision`));
check("a pass writes a test credit", credit.exists() && credit.data().method === "test");
check("a credited course can't be retested", (await expectError(learner.call("startAssessment", { courseId: "computer-vision", kind: "pre" }), "already-exists")) === true);

// Branch: platform → test → fail → stays required, cooldown
const nlp = await learner.call("startAssessment", { courseId: "natural-language-processing", kind: "pre" });
const key = await answerKey(nlp.attemptId);
const wrong = Object.fromEntries(Object.entries(key).map(([id, correct]) => [id, (Number(correct) + 1) % 4]));
const fail = await learner.call("submitAssessment", { attemptId: nlp.attemptId, answers: wrong });
check("all-wrong answers fail", fail.passed === false && fail.score === 0);
check("a fail names the weak skills", fail.weakSkills.length > 0, fail.weakSkills.join(", "));
check("a fail writes no credit", !(await getDoc(doc(learner.db, "pathwayCredits", `${uid}_natural-language-processing`))).exists());
const retake = await expectError(learner.call("startAssessment", { courseId: "natural-language-processing", kind: "pre" }), "resource-exhausted");
check("the 7-day cooldown blocks a retake", retake === true, String(retake));
const after = await learner.call("preAssessmentStatus", { courseIds: ["natural-language-processing"] });
check("status reports the cooldown and last score", after["natural-language-processing"].retakeInMs > 0 && after["natural-language-processing"].lastScore === 0);

// Branch: institution → credential → approve / reject
const claimRef = doc(collection(learner.db, "credentialClaims"));
await setDoc(claimRef, {
  uid,
  specId: "artificial-intelligence",
  specName: "Artificial Intelligence",
  courseKey: "deep-learning-with-tensorflow",
  courseName: "Deep Learning with TensorFlow",
  institution: "IIIT Pune",
  credentialId: "DL-2025-77",
  url: "https://example.edu/verify/DL-2025-77",
  proofPath: "",
  proofName: "",
  status: "pending",
  createdAt: Date.now(),
});
const rejectRef = doc(collection(learner.db, "credentialClaims"));
await setDoc(rejectRef, {
  uid,
  specId: "artificial-intelligence",
  specName: "Artificial Intelligence",
  courseKey: "machine-learning-fundamentals",
  courseName: "Machine Learning Fundamentals",
  institution: "Some College",
  credentialId: "XX",
  url: "https://example.edu/x",
  proofPath: "",
  proofName: "",
  status: "pending",
  createdAt: Date.now(),
});
check("learner submits two credential claims", true);

const adminClient = client("admin");
const { user: adminUser } = await createUserWithEmailAndPassword(adminClient.auth, `admin${stamp}@test.dev`, "secret123");
await adminAuth().setCustomUserClaims(adminUser.uid, { admin: true, role: "admin" });
await signInWithEmailAndPassword(adminClient.auth, `admin${stamp}@test.dev`, "secret123");
await adminClient.auth.currentUser.getIdToken(true);

const pending = await getDocs(query(collection(adminClient.db, "credentialClaims"), where("status", "==", "pending")));
check("admin sees pending claims", pending.docs.some((d) => d.id === claimRef.id));

const approve = writeBatch(adminClient.db);
approve.set(doc(adminClient.db, "credentialClaims", claimRef.id), { status: "approved", reason: "", reviewerUid: adminUser.uid, reviewedAt: Date.now() }, { merge: true });
approve.set(doc(adminClient.db, "pathwayCredits", `${uid}_deep-learning-with-tensorflow`), { uid, courseKey: "deep-learning-with-tensorflow", method: "credential", claimId: claimRef.id, creditedAt: Date.now() });
approve.set(doc(collection(adminClient.db, "notifications", uid, "items")), { type: "credential", title: "Credited", body: "", link: "", read: false, createdAt: Date.now() });
await approve.commit();
const reject = writeBatch(adminClient.db);
reject.set(doc(adminClient.db, "credentialClaims", rejectRef.id), { status: "rejected", reason: "ID not found in the college register", reviewerUid: adminUser.uid, reviewedAt: Date.now() }, { merge: true });
await reject.commit();

const dl = await getDoc(doc(learner.db, "pathwayCredits", `${uid}_deep-learning-with-tensorflow`));
check("an approved credential credits the course", dl.exists() && dl.data().method === "credential");
const rejected = await getDoc(doc(learner.db, "credentialClaims", rejectRef.id));
check("a rejected claim carries the reason to the learner", rejected.data().status === "rejected" && rejected.data().reason.length > 0);
const notes = await getDocs(collection(learner.db, "notifications", uid, "items"));
check("the learner is notified", notes.size === 1);

// Certificate gating: 2 credited, 2 open → not eligible yet
const certError = await expectError(learner.call("issueCertificate", { kind: "specialization", refId: "artificial-intelligence" }), "failed-precondition");
check("a specialization certificate still needs the open courses", certError === true, String(certError));

// Recruiter approval queue (/admin/recruiters)
const recruiter = client("recruiter");
const { user: recUser } = await createUserWithEmailAndPassword(recruiter.auth, `rec${stamp}@test.dev`, "secret123");
await setDoc(doc(recruiter.db, "users", recUser.uid), { displayName: "Ravi Recruiter", email: `rec${stamp}@test.dev`, recruiterRequested: true }, { merge: true });
const queue = await getDocs(query(collection(adminClient.db, "users"), where("recruiterRequested", "==", true)));
check("the admin queue lists the recruiter request", queue.docs.some((d) => d.id === recUser.uid));
await adminClient.call("approveRecruiter", { uid: recUser.uid });
const recClaims = (await adminAuth().getUser(recUser.uid)).customClaims || {};
check("approval sets the recruiter claim server-side", recClaims.role === "recruiter" && recClaims.recruiterStatus === "approved");
check("a non-admin cannot approve", (await expectError(learner.call("approveRecruiter", { uid }), "permission-denied")) === true);

console.log(failures ? `\n${failures} check(s) failed` : "\npathway e2e ok");
process.exit(failures ? 1 : 0);
