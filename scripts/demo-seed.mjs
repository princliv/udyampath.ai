// Demo data for the emulators: a learner part-way through the journey, an admin, and a recruiter request.
// Run with the emulators up (same project ID as .env.local):  npm run seed:demo
//
//   learner@demo.dev / demo1234  Data Science pathway: 1 course credited by test, 1 credential pending review,
//                                Data Science certificate (so the Data Analyst simulator is unlocked), lives in Indore
//   admin@demo.dev   / demo1234  admin claim: /admin/credentials, /admin/recruiters, /admin/cities
//   recruiter@demo.dev / demo1234  asked to be a recruiter, waiting in /admin/recruiters
//
// Emulators only: the script sets FIRESTORE_EMULATOR_HOST / FIREBASE_AUTH_EMULATOR_HOST itself, and with those set
// the Admin SDK talks to the emulators and never to the live project.

import { readFileSync } from "node:fs";
import { initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";

process.env.FIRESTORE_EMULATOR_HOST ||= "127.0.0.1:8080";
process.env.FIREBASE_AUTH_EMULATOR_HOST ||= "127.0.0.1:9099";

function projectIdFromEnv() {
  try {
    const line = readFileSync(new URL("../.env.local", import.meta.url), "utf8")
      .split(/\r?\n/)
      .find((row) => row.startsWith("VITE_FIREBASE_PROJECT_ID="));
    return line?.split("=")[1]?.replace(/["']/g, "").trim();
  } catch {
    return undefined;
  }
}

const projectId = process.env.FIREBASE_PROJECT_ID || projectIdFromEnv() || "demo-udyam";
initializeApp({ projectId });
const auth = getAuth();
const db = getFirestore();
const PASSWORD = "demo1234";

async function account(email, displayName, claims) {
  let user;
  try {
    user = await auth.getUserByEmail(email);
  } catch {
    user = await auth.createUser({ email, password: PASSWORD, displayName });
  }
  if (claims) await auth.setCustomUserClaims(user.uid, claims);
  return user;
}

const now = Date.now();
const learner = await account("learner@demo.dev", "Asha Verma");
const admin = await account("admin@demo.dev", "Demo Admin", { admin: true, role: "admin" });
const recruiter = await account("recruiter@demo.dev", "Ravi Mehta");

await db.doc(`users/${learner.uid}`).set(
  {
    displayName: "Asha Verma",
    email: "learner@demo.dev",
    onboarding: { completed: true },
    location: { cityId: "indore", label: "Indore" },
    preferences: { goal: "Data analyst", lifestyle: "medium", arrangement: "shared", savingsBufferPct: 10 },
  },
  { merge: true },
);
await db.doc(`users/${admin.uid}`).set({ displayName: "Demo Admin", email: "admin@demo.dev", onboarding: { completed: true } }, { merge: true });
await db.doc(`users/${recruiter.uid}`).set({ displayName: "Ravi Mehta", email: "recruiter@demo.dev", phone: "+91 98000 00000", recruiterRequested: true, onboarding: { completed: true } }, { merge: true });

await db.doc(`pathwayPlans/${learner.uid}_data-science`).set({
  uid: learner.uid,
  specId: "data-science",
  specName: "Data Science",
  hasPriorKnowledge: true,
  known: { "python-for-data-science": { source: "coursera" }, "data-visualization": { source: "institution" } },
  createdAt: now,
  updatedAt: now,
});
await db.doc(`pathwayCredits/${learner.uid}_python-for-data-science`).set({
  uid: learner.uid,
  courseKey: "python-for-data-science",
  method: "test",
  score: 88,
  creditedAt: now,
});
const pending = await db.collection("credentialClaims").where("uid", "==", learner.uid).where("courseKey", "==", "data-visualization").get();
if (pending.empty) {
  await db.collection("credentialClaims").add({
    uid: learner.uid,
    learnerName: "Asha Verma",
    learnerEmail: "learner@demo.dev",
    specId: "data-science",
    specName: "Data Science",
    courseKey: "data-visualization",
    courseName: "Data Visualization",
    institution: "Devi Ahilya Vishwavidyalaya, Indore",
    credentialId: "DAVV-DV-2025-0412",
    url: "https://example.edu/verify/DAVV-DV-2025-0412",
    proofPath: "",
    proofName: "",
    status: "pending",
    createdAt: now,
  });
}
const certs = await db.collection("certificates").where("uid", "==", learner.uid).get();
if (!certs.docs.some((item) => item.data().refId === "data-science")) {
  await db.collection("certificates").add({
    uid: learner.uid,
    kind: "specialization",
    refId: "data-science",
    title: "Data Science",
    recipientName: "Asha Verma",
    issuedAt: now,
    pdfPath: "",
    creditedCourseIds: ["python-for-data-science"],
    note: "Demo certificate seeded for the simulator walkthrough",
  });
}

console.log(`Demo data ready in project "${projectId}" (emulators). Password for all accounts: ${PASSWORD}`);
console.log("  learner@demo.dev   → /learn, /specializations/data-science, /jobs, /simulator/data-analyst");
console.log("  admin@demo.dev     → /admin/credentials, /admin/recruiters, /admin/cities");
console.log("  recruiter@demo.dev → waiting for approval in /admin/recruiters");
process.exit(0);
