import { describe, expect, test } from "vitest";
import { fromRecruiterPosting } from "./data";

const cities = [
  { id: "pune", name: "Pune", aliases: [] },
  { id: "bengaluru", name: "Bengaluru", aliases: ["bangalore"] },
];

describe("fromRecruiterPosting", () => {
  test("uses picked cities and the salary period from the new form", () => {
    const job = fromRecruiterPosting({ id: "a", title: "SDE", cityIds: ["pune", "atlantis"], salary: "600000", salaryMax: "800000", salaryPeriod: "year", mode: "Hybrid", roleType: "Job" }, cities);
    expect(job.cityIds).toEqual(["pune"]);
    expect(job.salary).toEqual({ min: 600000, max: 800000, period: "year" });
    expect(job.mode).toBe("hybrid");
    expect(job.kind).toBe("job");
  });

  test("reads cities from free-text location on older postings and keeps the bare salary", () => {
    const job = fromRecruiterPosting({ id: "b", position: "Intern", location: "Bangalore, KA", salary: "15000", mode: "Work From Home", roleType: "Internship" }, cities);
    expect(job.cityIds).toEqual(["bengaluru"]);
    expect(job.salary).toBe(15000);
    expect(job.mode).toBe("remote");
    expect(job.kind).toBe("internship");
    expect(job.title).toBe("Intern");
  });

  test("defaults to on-site and no cities when nothing is given", () => {
    const job = fromRecruiterPosting({ id: "c", mode: "In Office" }, cities);
    expect(job.mode).toBe("onsite");
    expect(job.cityIds).toEqual([]);
    expect(job.salary).toBeNull();
  });
});

describe("badgeMatch", () => {
  test("returns the preferred fields the learner holds a badge in", async () => {
    const { badgeMatch } = await import("./data");
    const job = { preferredBadgeFields: ["Data Science", "Cybersecurity"] };
    expect(badgeMatch(job, [{ field: "Data Science" }])).toEqual(["Data Science"]);
    expect(badgeMatch(job, [])).toEqual([]);
    expect(badgeMatch({}, [{ field: "Data Science" }])).toEqual([]);
  });
});
