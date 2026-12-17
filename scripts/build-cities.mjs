// Builds public/cities.json (PLAN §6 `cities` shape) from public/citydata.json plus Tier-2/3 estimates.
// Run: node scripts/build-cities.mjs
//
// Model (documented in DECISIONS D23):
//  - The 2025 city sheet values become the "medium" lifestyle for a single person.
//  - low / high are derived with fixed per-category multipliers.
//  - Tier-2/3 cities are UdyamPath estimates and are flagged verified:false until someone checks
//    them against listings. The UI shows "unverified estimate" next to them.

import { readFileSync, writeFileSync } from "node:fs";

const MULTIPLIERS = {
  rent: { low: 0.65, high: 1.6 },
  food: { low: 0.75, high: 1.5 },
  transport: { low: 0.7, high: 1.6 },
  utilities: { low: 0.8, high: 1.3 },
  misc: { low: 0.6, high: 1.8 },
  other: { low: 0.6, high: 1.8 },
};

const round = (value) => Math.round(value / 100) * 100;

function tiers(medium) {
  return Object.fromEntries(
    Object.entries(medium).map(([key, value]) => [
      key,
      { low: round(value * MULTIPLIERS[key].low), medium: value, high: round(value * MULTIPLIERS[key].high) },
    ]),
  );
}

const SHEET_SOURCE = "UdyamPath 2025 city cost sheet (citydata.json)";
const ESTIMATE_SOURCE = "UdyamPath estimate from public rent and price ranges";
const UPDATED = "2026-12-17";

const META = {
  Bengalore: { id: "bengaluru", name: "Bengaluru", state: "Karnataka", tier: 1, aliases: ["bangalore", "bengalore", "blr"] },
  Hyderabad: { id: "hyderabad", name: "Hyderabad", state: "Telangana", tier: 1, aliases: ["hyd"] },
  Chennai: { id: "chennai", name: "Chennai", state: "Tamil Nadu", tier: 1, aliases: ["madras"] },
  Pune: { id: "pune", name: "Pune", state: "Maharashtra", tier: 1, aliases: [] },
  Gurgaon: { id: "gurugram", name: "Gurugram", state: "Haryana", tier: 1, aliases: ["gurgaon", "ggn"] },
  Noida: { id: "noida", name: "Noida", state: "Uttar Pradesh", tier: 1, aliases: ["greater noida"] },
  Mumbai: { id: "mumbai", name: "Mumbai", state: "Maharashtra", tier: 1, aliases: ["bombay"] },
  Kolkata: { id: "kolkata", name: "Kolkata", state: "West Bengal", tier: 1, aliases: ["calcutta"] },
  Ahmedabad: { id: "ahmedabad", name: "Ahmedabad", state: "Gujarat", tier: 1, aliases: ["amdavad"] },
};

// Medium, single person, ₹/month: rent, food, transport, utilities, misc, other
const ESTIMATES = [
  ["indore", "Indore", "Madhya Pradesh", 2, [11000, 6000, 2000, 2500, 3000, 1500]],
  ["jaipur", "Jaipur", "Rajasthan", 2, [12000, 6500, 2200, 2800, 3200, 1500]],
  ["lucknow", "Lucknow", "Uttar Pradesh", 2, [11000, 6000, 2000, 2700, 3000, 1500]],
  ["bhopal", "Bhopal", "Madhya Pradesh", 2, [10000, 5800, 1800, 2500, 2800, 1400]],
  ["coimbatore", "Coimbatore", "Tamil Nadu", 2, [11000, 6000, 2000, 2600, 3000, 1500]],
  ["chandigarh", "Chandigarh", "Chandigarh", 2, [15000, 7000, 2500, 3000, 3800, 1800]],
  ["kochi", "Kochi", "Kerala", 2, [13000, 6800, 2300, 2800, 3300, 1600]],
  ["nagpur", "Nagpur", "Maharashtra", 2, [10000, 5800, 1900, 2600, 2900, 1400]],
  ["bhubaneswar", "Bhubaneswar", "Odisha", 2, [10500, 5800, 1900, 2500, 2900, 1400]],
  ["patna", "Patna", "Bihar", 2, [9000, 5500, 1700, 2400, 2600, 1300]],
  ["dehradun", "Dehradun", "Uttarakhand", 2, [11000, 6000, 2000, 2600, 3000, 1500]],
  ["roorkee", "Roorkee", "Uttarakhand", 3, [7000, 5000, 1200, 2000, 2200, 1000]],
];

const sheet = JSON.parse(readFileSync(new URL("../public/citydata.json", import.meta.url), "utf8"));

const fromSheet = sheet.map((row) => {
  const meta = META[row.city];
  if (!meta) throw new Error(`No metadata for ${row.city}`);
  return {
    ...meta,
    image: row.image,
    costs: tiers({
      rent: row.monthly_rent,
      food: row.food_expense,
      transport: row.transport,
      utilities: row.utilities,
      misc: row.miscellaneous,
      other: row.other,
    }),
    sources: [SHEET_SOURCE],
    verified: true,
    // The sheet has no exact date, only the year. Don't invent one.
    updatedAt: null,
    asOf: "2025",
  };
});

const estimated = ESTIMATES.map(([id, name, state, tier, [rent, food, transport, utilities, misc, other]]) => ({
  id,
  name,
  state,
  tier,
  aliases: [],
  image: "",
  costs: tiers({ rent, food, transport, utilities, misc, other }),
  sources: [ESTIMATE_SOURCE],
  verified: false,
  updatedAt: UPDATED,
  asOf: null,
}));

const cities = [...fromSheet, ...estimated].sort((a, b) => a.tier - b.tier || a.name.localeCompare(b.name));
writeFileSync(new URL("../public/cities.json", import.meta.url), `${JSON.stringify({ version: 2, multipliers: MULTIPLIERS, cities }, null, 2)}\n`);
console.log(`wrote ${cities.length} cities (${estimated.length} unverified estimates)`);
