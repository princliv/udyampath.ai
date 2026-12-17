import { readFileSync } from "node:fs";
import { assertFails, assertSucceeds, initializeTestEnvironment } from "@firebase/rules-unit-testing";
import { doc, getDoc, setDoc } from "firebase/firestore";

const testEnv = await initializeTestEnvironment({
  projectId: "demo-udyam",
  firestore: {
    rules: readFileSync(new URL("../firestore.rules", import.meta.url), "utf8"),
    host: "127.0.0.1",
    port: 8080,
  },
});

function check(name, promise) {
  return promise.then(
    () => console.log(`ok ${name}`),
    (error) => {
      console.error(`failed ${name}`);
      throw error;
    },
  );
}

await testEnv.clearFirestore();

const alice = testEnv.authenticatedContext("alice");
await check(
  "owner creates a profile",
  assertSucceeds(setDoc(doc(alice.firestore(), "users", "alice"), { displayName: "Alice" })),
);
await check(
  "owner cannot write role",
  assertFails(setDoc(doc(alice.firestore(), "users", "alice"), { role: "admin" }, { merge: true })),
);
await check(
  "owner writes private data",
  assertSucceeds(setDoc(doc(alice.firestore(), "users", "alice", "private", "notes"), { value: [1] })),
);

const bob = testEnv.authenticatedContext("bob");
await check(
  "another user cannot read private data",
  assertFails(getDoc(doc(bob.firestore(), "users", "alice", "private", "notes"))),
);

await testEnv.withSecurityRulesDisabled(async (context) => {
  await setDoc(doc(context.firestore(), "courses", "java"), { title: "Java" });
});
await check(
  "public can read courses",
  assertSucceeds(getDoc(doc(testEnv.unauthenticatedContext().firestore(), "courses", "java"))),
);
await check(
  "a learner cannot write courses",
  assertFails(setDoc(doc(alice.firestore(), "courses", "hack"), { title: "nope" })),
);

await check(
  "an unapproved account cannot post",
  assertFails(
    setDoc(doc(alice.firestore(), "Recruiters", "alice", "jobs", "one"), { recruiterId: "alice", title: "Role" }),
  ),
);

const approved = testEnv.authenticatedContext("approved", { recruiterStatus: "approved" });
await check(
  "an approved recruiter can post",
  assertSucceeds(
    setDoc(doc(approved.firestore(), "Recruiters", "approved", "jobs", "one"), {
      recruiterId: "approved",
      title: "Role",
    }),
  ),
);

const legacy = testEnv.authenticatedContext("legacy");
await check(
  "a recruiter without a user document can still post",
  assertSucceeds(
    setDoc(doc(legacy.firestore(), "Recruiters", "legacy", "jobs", "one"), { recruiterId: "legacy", title: "Old" }),
  ),
);

await check(
  "question banks stay closed",
  assertFails(getDoc(doc(alice.firestore(), "questionBanks", "course", "questions", "q1"))),
);

await check(
  "a learner enrolls only on their own id",
  assertSucceeds(
    setDoc(doc(alice.firestore(), "enrollments", "alice_amazon-java"), {
      uid: "alice",
      courseId: "amazon-java",
      progressPct: 0,
      status: "in_progress",
      lessonsDone: {},
    }),
  ),
);
await check(
  "a learner cannot enroll as someone else",
  assertFails(
    setDoc(doc(alice.firestore(), "enrollments", "bob_amazon-java"), {
      uid: "bob",
      courseId: "amazon-java",
      progressPct: 0,
    }),
  ),
);
await check(
  "attempts stay closed to the client",
  assertFails(getDoc(doc(alice.firestore(), "assessmentAttempts", "one"))),
);

await check(
  "a learner cannot mark their own final as passed",
  assertFails(
    setDoc(doc(alice.firestore(), "enrollments", "alice_amazon-java"), { passedFinal: true }, { merge: true }),
  ),
);

await testEnv.withSecurityRulesDisabled(async (context) => {
  await setDoc(doc(context.firestore(), "certificates", "cert-1"), {
    uid: "alice",
    title: "Java",
    recipientName: "Alice",
  });
});
await check(
  "anyone can read a certificate",
  assertSucceeds(getDoc(doc(testEnv.unauthenticatedContext().firestore(), "certificates", "cert-1"))),
);
await check(
  "a learner cannot write a certificate",
  assertFails(setDoc(doc(alice.firestore(), "certificates", "fake"), { uid: "alice", title: "Fake" })),
);

// Hybrid Pathway
const plan = { uid: "alice", specId: "artificial-intelligence", hasPriorKnowledge: true, known: { "computer-vision": { source: "coursera" } } };
await check(
  "a learner saves their own pathway plan",
  assertSucceeds(setDoc(doc(alice.firestore(), "pathwayPlans", "alice_artificial-intelligence"), plan)),
);
await check(
  "a plan cannot carry a credit field",
  assertFails(setDoc(doc(alice.firestore(), "pathwayPlans", "alice_artificial-intelligence"), { ...plan, credited: ["computer-vision"] })),
);
await check(
  "a learner cannot write someone else's plan",
  assertFails(setDoc(doc(bob.firestore(), "pathwayPlans", "alice_artificial-intelligence"), { ...plan, uid: "bob" })),
);
await check(
  "a learner cannot credit themselves",
  assertFails(
    setDoc(doc(alice.firestore(), "pathwayCredits", "alice_computer-vision"), {
      uid: "alice",
      courseKey: "computer-vision",
      method: "test",
    }),
  ),
);

const claim = {
  uid: "alice",
  courseKey: "computer-vision",
  courseName: "Computer Vision",
  specId: "artificial-intelligence",
  institution: "IIIT Pune",
  credentialId: "CV-2025-118",
  proofPath: "",
  status: "pending",
};
await check(
  "a learner submits a pending credential claim",
  assertSucceeds(setDoc(doc(alice.firestore(), "credentialClaims", "claim-1"), claim)),
);
await check(
  "a learner cannot submit a pre-approved claim",
  assertFails(setDoc(doc(alice.firestore(), "credentialClaims", "claim-2"), { ...claim, status: "approved" })),
);
await check(
  "a learner cannot approve their own claim",
  assertFails(setDoc(doc(alice.firestore(), "credentialClaims", "claim-1"), { ...claim, status: "approved" })),
);
await check(
  "another learner cannot read the claim",
  assertFails(getDoc(doc(bob.firestore(), "credentialClaims", "claim-1"))),
);

const admin = testEnv.authenticatedContext("root", { admin: true });
await check(
  "an admin approves a claim",
  assertSucceeds(
    setDoc(
      doc(admin.firestore(), "credentialClaims", "claim-1"),
      { status: "approved", reviewerUid: "root", reviewedAt: 1 },
      { merge: true },
    ),
  ),
);
await check(
  "an admin writes the credential credit",
  assertSucceeds(
    setDoc(doc(admin.firestore(), "pathwayCredits", "alice_computer-vision"), {
      uid: "alice",
      courseKey: "computer-vision",
      method: "credential",
      claimId: "claim-1",
    }),
  ),
);
await check(
  "the learner reads their credit",
  assertSucceeds(getDoc(doc(alice.firestore(), "pathwayCredits", "alice_computer-vision"))),
);
await check(
  "a reviewed claim cannot be reviewed again",
  assertFails(
    setDoc(doc(admin.firestore(), "credentialClaims", "claim-1"), { status: "rejected", reason: "late" }, { merge: true }),
  ),
);
await check(
  "an admin notifies the learner",
  assertSucceeds(
    setDoc(doc(admin.firestore(), "notifications", "alice", "items", "n1"), { title: "Approved", read: false }),
  ),
);
await check(
  "the learner marks it read",
  assertSucceeds(setDoc(doc(alice.firestore(), "notifications", "alice", "items", "n1"), { read: true }, { merge: true })),
);

// Applications
const application = { jobId: "nimbus-junior-data-analyst", jobTitle: "Junior Data Analyst", company: "Nimbus Retail", uid: "alice", recruiterId: "rec1", resumePath: "", note: "", badgeIds: [], status: "submitted", createdAt: 1 };
await check(
  "a learner applies on their own id",
  assertSucceeds(setDoc(doc(alice.firestore(), "applications", "alice_nimbus-junior-data-analyst"), application)),
);
await check(
  "a learner cannot apply as someone else",
  assertFails(setDoc(doc(bob.firestore(), "applications", "alice_other"), { ...application, jobId: "other" })),
);
await check(
  "a learner cannot name themselves as the recruiter (and then hire themselves)",
  assertFails(setDoc(doc(alice.firestore(), "applications", "alice_self"), { ...application, jobId: "self", recruiterId: "alice" })),
);
await check(
  "a learner cannot shortlist themselves",
  assertFails(setDoc(doc(alice.firestore(), "applications", "alice_x"), { ...application, jobId: "x", status: "shortlisted" })),
);
const rec1 = testEnv.authenticatedContext("rec1");
await check(
  "the posting recruiter reads the application",
  assertSucceeds(getDoc(doc(rec1.firestore(), "applications", "alice_nimbus-junior-data-analyst"))),
);
await check(
  "the posting recruiter moves it to shortlisted",
  assertSucceeds(setDoc(doc(rec1.firestore(), "applications", "alice_nimbus-junior-data-analyst"), { status: "shortlisted", updatedAt: 2 }, { merge: true })),
);
await check(
  "another learner cannot read the application",
  assertFails(getDoc(doc(bob.firestore(), "applications", "alice_nimbus-junior-data-analyst"))),
);

// Simulator
await check(
  "a learner cannot write their own simulator run",
  assertFails(setDoc(doc(alice.firestore(), "simulatorRuns", "alice_data-analyst"), { uid: "alice", state: "completed" })),
);
await check(
  "a learner cannot mint a badge",
  assertFails(setDoc(doc(alice.firestore(), "badges", "fake"), { uid: "alice", field: "Data Science" })),
);
await testEnv.withSecurityRulesDisabled(async (context) => {
  await setDoc(doc(context.firestore(), "badges", "badge-1"), { uid: "alice", field: "Data Science" });
});
await check(
  "anyone can verify a badge",
  assertSucceeds(getDoc(doc(testEnv.unauthenticatedContext().firestore(), "badges", "badge-1"))),
);

// Interview practice
await check(
  "a learner saves their own practice attempt",
  assertSucceeds(setDoc(doc(alice.firestore(), "interviewPractice", "p1"), { uid: "alice", answer: "text", round: "System Design" })),
);
await check(
  "another learner cannot read it",
  assertFails(getDoc(doc(bob.firestore(), "interviewPractice", "p1"))),
);

// Recruiter approval queue
await check(
  "an admin reads a user profile",
  assertSucceeds(getDoc(doc(testEnv.authenticatedContext("root2", { admin: true }).firestore(), "users", "alice"))),
);
await check(
  "a learner still cannot read someone else's profile",
  assertFails(getDoc(doc(bob.firestore(), "users", "alice"))),
);

// Waitlist
await check(
  "a guest joins the Plus waitlist",
  assertSucceeds(setDoc(doc(testEnv.unauthenticatedContext().firestore(), "waitlist", "w1"), { email: "asha@example.com", uid: null, feature: "plus", createdAt: 1 })),
);
await check(
  "a junk email is refused",
  assertFails(setDoc(doc(testEnv.unauthenticatedContext().firestore(), "waitlist", "w2"), { email: "not-an-email", uid: null, feature: "plus", createdAt: 1 })),
);
await check(
  "nobody can read the waitlist from the client",
  assertFails(getDoc(doc(alice.firestore(), "waitlist", "w1"))),
);

await testEnv.cleanup();
console.log("rules ok");
