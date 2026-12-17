import { CATEGORIES, LIFESTYLES } from "./affordability";

export const MAX_MONTHLY = 500000;

/** Checks an edited cost table. Returns { "rent.low": "message", … }; empty means valid. */
export function validateCosts(costs) {
  const errors = {};
  for (const category of CATEGORIES) {
    const row = costs?.[category] || {};
    for (const tier of LIFESTYLES) {
      const raw = String(row[tier] ?? "").trim();
      const value = Number(raw);
      // Number("") is 0, so a blank must be rejected explicitly or it would save as ₹0.
      if (raw === "" || !Number.isFinite(value) || value < 0) errors[`${category}.${tier}`] = "Enter an amount of ₹0 or more.";
      else if (value > MAX_MONTHLY) errors[`${category}.${tier}`] = "That's more than ₹5,00,000 a month. Check the number.";
    }
    if (!errors[`${category}.low`] && !errors[`${category}.medium`] && Number(row.low) > Number(row.medium)) {
      errors[`${category}.low`] = "Low can't be more than medium.";
    }
    if (!errors[`${category}.medium`] && !errors[`${category}.high`] && Number(row.medium) > Number(row.high)) {
      errors[`${category}.high`] = "High can't be less than medium.";
    }
  }
  return errors;
}

/** The Firestore record an admin save writes (PLAN §6 cities). */
export function cityRecord(city, { costs, verified, source }, today = new Date()) {
  const clean = Object.fromEntries(
    CATEGORIES.map((category) => [category, Object.fromEntries(LIFESTYLES.map((tier) => [tier, Math.round(Number(costs[category][tier]))]))]),
  );
  return {
    name: city.name,
    state: city.state,
    tier: city.tier,
    aliases: city.aliases || [],
    image: city.image || "",
    costs: clean,
    sources: [String(source || "").trim() || "UdyamPath admin edit"],
    verified: Boolean(verified),
    updatedAt: today.toISOString().slice(0, 10),
    asOf: null,
  };
}
