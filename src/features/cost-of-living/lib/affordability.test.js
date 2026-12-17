import { describe, expect, test } from "vitest";
import {
  annualIncomeTax,
  cityExpense,
  classifyJob,
  estimateInHand,
  findCity,
  monthlyGross,
  professionalTax,
  salaryNeeded,
} from "./affordability";

const cost = (low, medium, high) => ({ low, medium, high });
const pune = {
  id: "pune",
  name: "Pune",
  state: "Maharashtra",
  costs: {
    rent: cost(12000, 18000, 30000),
    food: cost(5000, 7000, 11000),
    transport: cost(1500, 2500, 4000),
    utilities: cost(2000, 3000, 4000),
    misc: cost(2000, 3500, 6000),
    other: cost(1000, 1500, 3000),
  },
};
const indore = {
  id: "indore",
  name: "Indore",
  state: "Madhya Pradesh",
  aliases: ["indor"],
  costs: {
    rent: cost(7000, 11000, 18000),
    food: cost(4500, 6000, 9000),
    transport: cost(1400, 2000, 3200),
    utilities: cost(2000, 2500, 3300),
    misc: cost(1800, 3000, 5400),
    other: cost(900, 1500, 2700),
  },
};
const delhi = { ...pune, id: "noida", name: "Noida", state: "Uttar Pradesh" };
const cities = { pune, indore, noida: delhi };

describe("cityExpense", () => {
  test("adds the six categories for the chosen lifestyle", () => {
    expect(cityExpense(pune, "medium").total).toBe(35500);
    expect(cityExpense(pune, "low").total).toBe(23500);
    expect(cityExpense(pune, "high").total).toBe(58000);
  });

  test("shared housing pays 60% of the rent", () => {
    const shared = cityExpense(pune, "medium", "shared");
    expect(shared.categories.rent).toBe(10800);
    expect(shared.total).toBe(35500 - 18000 + 10800);
  });

  test("treats a missing category as zero", () => {
    const partial = { costs: { rent: cost(1, 10000, 3) } };
    expect(cityExpense(partial).total).toBe(10000);
  });

  test("falls back to medium for an unknown lifestyle and returns null without data", () => {
    expect(cityExpense(pune, "luxury").lifestyle).toBe("medium");
    expect(cityExpense(null)).toBeNull();
  });
});

describe("monthlyGross", () => {
  test("uses the minimum of a range and its period", () => {
    expect(monthlyGross({ min: 600000, max: 900000, period: "year" })).toEqual({ monthly: 50000, period: "year", assumed: false });
    expect(monthlyGross({ min: 25000, max: 30000, period: "month" }).monthly).toBe(25000);
  });

  test("reads legacy bare numbers with the ₹1 lakh rule and flags the guess", () => {
    expect(monthlyGross("45000")).toEqual({ monthly: 45000, period: "month", assumed: true });
    expect(monthlyGross(900000).monthly).toBe(75000);
  });

  test("returns null for missing or nonsense pay", () => {
    expect(monthlyGross(null)).toBeNull();
    expect(monthlyGross("")).toBeNull();
    expect(monthlyGross("negotiable")).toBeNull();
    expect(monthlyGross({ period: "year" })).toBeNull();
  });
});

describe("income tax (new regime, FY 2025-26)", () => {
  test("nil up to ₹12L taxable thanks to the 87A rebate", () => {
    expect(annualIncomeTax(600000)).toBe(0);
    expect(annualIncomeTax(1275000)).toBe(0);
  });

  test("marginal relief just above ₹12L taxable", () => {
    // taxable 12,10,000 → slab tax 61,500, capped at the 10,000 earned above 12L, + 4% cess
    expect(annualIncomeTax(1285000)).toBe(10400);
  });

  test("full slab tax with cess at higher pay", () => {
    // taxable 13,00,000 → 20,000 + 40,000 + 15,000 = 75,000 × 1.04
    expect(annualIncomeTax(1375000)).toBe(78000);
    // taxable 29,25,000 → 4,57,500 × 1.04
    expect(annualIncomeTax(3000000)).toBe(475800);
  });
});

describe("estimateInHand", () => {
  test("deducts EPF on a 50% basic and state professional tax", () => {
    expect(estimateInHand(50000, { state: "Maharashtra" })).toMatchObject({ epf: 3000, professionalTax: 200, incomeTax: 0, inHand: 46800 });
    expect(estimateInHand(50000, { state: "Uttar Pradesh" }).professionalTax).toBe(0);
  });

  test("deducts monthly income tax at higher pay", () => {
    const pay = estimateInHand(250000, { state: "Karnataka" });
    expect(pay.incomeTax).toBe(Math.round(475800 / 12));
    expect(pay.inHand).toBe(250000 - 15000 - 200 - 39650);
  });

  test("takes internship stipends as they are", () => {
    expect(estimateInHand(15000, { kind: "internship", state: "Karnataka" })).toMatchObject({ inHand: 15000, stipend: true });
  });

  test("no professional tax at very low pay, and null for no pay", () => {
    expect(professionalTax("Karnataka", 12000)).toBe(0);
    expect(estimateInHand(0)).toBeNull();
  });
});

describe("classifyJob", () => {
  const user = { cityId: "indore", lifestyle: "medium", arrangement: "single", savingsBufferPct: 10 };

  test("remote jobs are always shown and compared with your own city", () => {
    const result = classifyJob({ job: { mode: "remote", cityIds: ["pune"], salary: { min: 30000, period: "month" } }, user, cities });
    expect(result.kind).toBe("remote");
    expect(result.cityId).toBe("indore");
  });

  test("on-site in your own city is always shown", () => {
    const result = classifyJob({ job: { mode: "onsite", cityIds: ["indore"], salary: { min: 20000, period: "month" } }, user, cities });
    expect(result.kind).toBe("same_city");
  });

  test("another city is recommended when in-hand covers costs plus the savings buffer", () => {
    const result = classifyJob({ job: { mode: "hybrid", cityIds: ["pune"], salary: { min: 600000, period: "year" } }, user, cities });
    // in-hand 46,800, buffer 4,680, Pune medium 35,500
    expect(result.kind).toBe("recommended");
    expect(result.surplus).toBe(46800 - 4680 - 35500);
  });

  test("another city is not recommended when it falls short, with the shortfall", () => {
    const result = classifyJob({ job: { mode: "onsite", cityIds: ["pune"], salary: { min: 35000, period: "month" } }, user, cities });
    expect(result.kind).toBe("not_recommended");
    expect(result.surplus).toBeLessThan(0);
  });

  test("the savings buffer alone can tip a job to not recommended", () => {
    const job = { mode: "onsite", cityIds: ["pune"], salary: { min: 40000, period: "month" } };
    // in-hand 40,000 − 2,400 − 200 = 37,400 covers 35,500, but not 35,500 + 3,740
    expect(classifyJob({ job, user: { ...user, savingsBufferPct: 0 }, cities }).kind).toBe("recommended");
    expect(classifyJob({ job, user, cities }).kind).toBe("not_recommended");
  });

  test("picks the cheapest listed office city", () => {
    const result = classifyJob({ job: { mode: "onsite", cityIds: ["pune", "noida", "indore"], salary: { min: 30000, period: "month" } }, user: { ...user, cityId: "mumbai" }, cities });
    expect(result.cityId).toBe("indore");
  });

  test("lifestyle and shared housing change the verdict", () => {
    const job = { mode: "onsite", cityIds: ["pune"], salary: { min: 38000, period: "month" } };
    expect(classifyJob({ job, user, cities }).kind).toBe("not_recommended");
    expect(classifyJob({ job, user: { ...user, arrangement: "shared" }, cities }).kind).toBe("recommended");
    expect(classifyJob({ job, user: { ...user, lifestyle: "low" }, cities }).kind).toBe("recommended");
  });

  test("unknown when pay or city data is missing", () => {
    expect(classifyJob({ job: { mode: "onsite", cityIds: ["pune"], salary: null }, user, cities }).kind).toBe("unknown");
    expect(classifyJob({ job: { mode: "onsite", cityIds: ["atlantis"], salary: 40000 }, user, cities }).kind).toBe("unknown");
  });

  test("remote without city data still classifies, just without numbers", () => {
    const result = classifyJob({ job: { mode: "remote", salary: 40000 }, user: {}, cities });
    expect(result.kind).toBe("remote");
    expect(result.surplus).toBeUndefined();
  });
});

describe("salaryNeeded and findCity", () => {
  test("the salary needed leaves exactly enough after tax and savings", () => {
    const need = salaryNeeded(pune, { lifestyle: "medium", savingsBufferPct: 10 });
    const at = estimateInHand(need.monthlyGross, { state: "Maharashtra" }).inHand;
    expect(at * 0.9).toBeGreaterThanOrEqual(35500);
    const below = estimateInHand(need.monthlyGross - 100, { state: "Maharashtra" }).inHand;
    expect(below * 0.9).toBeLessThan(35500);
    expect(need.annualCtc).toBe(need.monthlyGross * 12);
    expect(salaryNeeded(null)).toBeNull();
  });

  test("finds cities by id, name, alias or prefix", () => {
    const list = Object.values(cities);
    expect(findCity(list, "Pune").id).toBe("pune");
    expect(findCity(list, "indor").id).toBe("indore");
    expect(findCity(list, "ind").id).toBe("indore");
    expect(findCity(list, "")).toBeNull();
    expect(findCity(list, "zzz")).toBeNull();
  });
});
