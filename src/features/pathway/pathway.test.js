import { describe, expect, test } from "vitest";
import {
  STATUS,
  buildPathway,
  certificateEligibility,
  courseKey,
  creditId,
  isCredited,
  planId,
  creditWording,
  nextStep,
  parseWeeks,
  retakeDaysLeft,
  testedOutModules,
  totalWeeks,
  weakSkills,
  weeksSaved,
} from "./pathway";

const spec = {
  name: "Artificial Intelligence",
  courses: [
    { name: "Machine Learning Fundamentals", duration: "4 weeks" },
    { name: "Deep Learning with TensorFlow", duration: "6 weeks" },
    { name: "Computer Vision", duration: "5 weeks" },
    { name: "Natural Language Processing", duration: "5 weeks" },
  ],
};

const ml = courseKey("Machine Learning Fundamentals");
const dl = courseKey("Deep Learning with TensorFlow");
const cv = courseKey("Computer Vision");
const nlp = courseKey("Natural Language Processing");

describe("parseWeeks", () => {
  test("reads weeks, months and days", () => {
    expect(parseWeeks("4 weeks")).toBe(4);
    expect(parseWeeks("2 months")).toBe(8);
    expect(parseWeeks("14 days")).toBe(2);
    expect(parseWeeks("")).toBe(0);
  });
});

describe("buildPathway", () => {
  test("with no prior knowledge every course is required", () => {
    const items = buildPathway(spec);
    expect(items.map((item) => item.status)).toEqual(Array(4).fill(STATUS.required));
    expect(weeksSaved(items)).toBe(0);
    expect(totalWeeks(items)).toBe(20);
    expect(creditWording(items)).toBe("");
  });

  test("a passed pre-assessment credits the course and saves its weeks", () => {
    const items = buildPathway(spec, { credits: [{ courseKey: dl, method: "test", score: 80 }] });
    expect(items[1].status).toBe(STATUS.creditedTest);
    expect(weeksSaved(items)).toBe(6);
  });

  test("a pending credential shows pending, an approved one credits, a rejected one stays required with the reason", () => {
    const items = buildPathway(spec, {
      claims: [
        { courseKey: ml, status: "pending", createdAt: 2 },
        { courseKey: cv, status: "rejected", reason: "ID not found", createdAt: 1 },
        { courseKey: nlp, status: "approved", createdAt: 1 },
      ],
      credits: [{ courseKey: nlp, method: "credential" }],
    });
    expect(items[0].status).toBe(STATUS.pending);
    expect(items[2].status).toBe(STATUS.required);
    expect(items[2].rejectedReason).toBe("ID not found");
    expect(items[3].status).toBe(STATUS.creditedCredential);
  });

  test("the newest claim wins when a learner resubmits after a rejection", () => {
    const items = buildPathway(spec, {
      claims: [
        { courseKey: cv, status: "rejected", reason: "blurry", createdAt: 1 },
        { courseKey: cv, status: "pending", createdAt: 5 },
      ],
    });
    expect(items[2].status).toBe(STATUS.pending);
  });

  test("enrollments give in progress, and completed only with a passed final", () => {
    const items = buildPathway(spec, {
      enrollments: [
        { courseTitle: "Machine Learning Fundamentals", progressPct: 100, passedFinal: true },
        { courseTitle: "deep learning with tensorflow", progressPct: 100 },
      ],
    });
    expect(items[0].status).toBe(STATUS.completed);
    expect(items[1].status).toBe(STATUS.inProgress);
  });

  test("a credit beats an enrollment in progress", () => {
    const items = buildPathway(spec, {
      enrollments: [{ courseTitle: "Computer Vision", progressPct: 30 }],
      credits: [{ courseKey: cv, method: "test" }],
    });
    expect(items[2].status).toBe(STATUS.creditedTest);
  });

  test("keeps the source the learner claimed", () => {
    const items = buildPathway(spec, { plan: { known: { [ml]: { source: "coursera" } } } });
    expect(items[0].claimedSource).toBe("coursera");
    expect(items[1].claimedSource).toBeNull();
  });
});

describe("certificate eligibility", () => {
  test("credited and completed courses both count", () => {
    const items = buildPathway(spec, {
      credits: [
        { courseKey: ml, method: "test" },
        { courseKey: dl, method: "credential" },
      ],
      enrollments: [
        { courseTitle: "Computer Vision", progressPct: 100, passedFinal: true },
        { courseTitle: "Natural Language Processing", progressPct: 100, passedFinal: true },
      ],
    });
    const result = certificateEligibility(items);
    expect(result.eligible).toBe(true);
    expect(result.creditedCount).toBe(2);
    expect(result.creditedKeys).toEqual([ml, dl]);
    expect(creditWording(items)).toBe("2 of 4 courses credited via prior learning");
  });

  test("pending courses block the certificate", () => {
    const items = buildPathway(spec, {
      credits: [ml, dl, cv].map((key) => ({ courseKey: key, method: "test" })),
      claims: [{ courseKey: nlp, status: "pending" }],
    });
    const result = certificateEligibility(items);
    expect(result.eligible).toBe(false);
    expect(result.remaining).toEqual(["Natural Language Processing"]);
  });

  test("an empty specialization is never eligible", () => {
    expect(certificateEligibility([]).eligible).toBe(false);
  });
});

describe("nextStep", () => {
  test("prefers continuing, then starting, then waiting, then the certificate", () => {
    expect(nextStep(buildPathway(spec, { enrollments: [{ courseTitle: "Computer Vision", progressPct: 10 }] })).kind).toBe("continue");
    expect(nextStep(buildPathway(spec)).kind).toBe("start");
    const waiting = buildPathway(spec, {
      credits: [ml, dl, cv].map((key) => ({ courseKey: key, method: "test" })),
      claims: [{ courseKey: nlp, status: "pending" }],
    });
    expect(nextStep(waiting).kind).toBe("wait");
    const done = buildPathway(spec, { credits: [ml, dl, cv, nlp].map((key) => ({ courseKey: key, method: "test" })) });
    expect(nextStep(done).kind).toBe("certificate");
    expect(nextStep([]).kind).toBe("none");
  });
});

describe("ids", () => {
  test("plan and credit ids are uid-prefixed", () => {
    expect(planId("u1", "data-science")).toBe("u1_data-science");
    expect(creditId("u1", "computer-vision")).toBe("u1_computer-vision");
    expect(isCredited(STATUS.creditedCredential)).toBe(true);
    expect(isCredited(STATUS.completed)).toBe(false);
  });
});

describe("assessment helpers", () => {
  test("retake cooldown is 7 days", () => {
    const day = 24 * 60 * 60 * 1000;
    expect(retakeDaysLeft(null)).toBe(0);
    expect(retakeDaysLeft(1000, 1000 + day)).toBe(6);
    expect(retakeDaysLeft(1000, 1000 + 7 * day)).toBe(0);
  });

  test("modules at 80% or more are tested out", () => {
    expect(
      testedOutModules({ m1: { pct: 100, total: 2 }, m2: { pct: 50, total: 2 }, m3: { pct: 80, total: 5 }, m4: { pct: 0, total: 0 } }),
    ).toEqual(["m1", "m3"]);
  });

  test("weak skills are under the pass mark, weakest first", () => {
    expect(weakSkills({ a: { pct: 60, total: 5 }, b: { pct: 20, total: 5 }, c: { pct: 90, total: 2 } })).toEqual(["b", "a"]);
  });
});
