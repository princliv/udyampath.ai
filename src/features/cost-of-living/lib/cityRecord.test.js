import { describe, expect, test } from "vitest";
import { cityRecord, validateCosts } from "./cityRecord";

const row = (low, medium, high) => ({ low, medium, high });
const good = {
  rent: row(7000, 11000, 18000),
  food: row(4500, 6000, 9000),
  transport: row(1400, 2000, 3200),
  utilities: row(2000, 2500, 3300),
  misc: row(1800, 3000, 5400),
  other: row(900, 1500, 2700),
};

describe("validateCosts", () => {
  test("a sensible table passes", () => {
    expect(validateCosts(good)).toEqual({});
  });

  test("catches negatives, blanks, absurd amounts and out-of-order tiers", () => {
    const errors = validateCosts({
      ...good,
      rent: row(-1, 11000, 18000),
      food: row("", 6000, 9000),
      misc: row(1800, 3000, 900000),
      transport: row(3000, 2000, 3200),
      utilities: row(2000, 2500, 2400),
    });
    expect(Object.keys(errors).sort()).toEqual(["food.low", "misc.high", "rent.low", "transport.low", "utilities.high"]);
  });
});

describe("cityRecord", () => {
  test("rounds amounts, stamps the date and keeps the city identity", () => {
    const record = cityRecord(
      { name: "Indore", state: "Madhya Pradesh", tier: 2 },
      { costs: { ...good, rent: row("7000.4", 11000, 18000) }, verified: true, source: "  99acres listings, Dec 2026 " },
      new Date("2026-12-17T10:00:00Z"),
    );
    expect(record.costs.rent.low).toBe(7000);
    expect(record).toMatchObject({ name: "Indore", tier: 2, verified: true, updatedAt: "2026-12-17", asOf: null, sources: ["99acres listings, Dec 2026"] });
  });

  test("falls back to a generic source label", () => {
    expect(cityRecord({ name: "X", state: "Y", tier: 3 }, { costs: good, verified: false, source: "" }).sources).toEqual(["UdyamPath admin edit"]);
  });
});
