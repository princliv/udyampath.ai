// Financial job recommendation engine (PLAN §3.4). Pure functions, no I/O.
// Every number this produces is an ESTIMATE and the UI must say so.

export const CATEGORIES = ["rent", "food", "transport", "utilities", "misc", "other"];
export const LIFESTYLES = ["low", "medium", "high"];
export const SHARED_RENT_FACTOR = 0.6;
export const DEFAULT_BUFFER_PCT = 10;

/* ---------- Expenses ---------- */

/**
 * Monthly cost of living in a city for one person.
 * @param {{costs: Record<string, {low:number, medium:number, high:number}>}} city
 * @param {"low"|"medium"|"high"} lifestyle
 * @param {"single"|"shared"} arrangement  shared housing multiplies rent by 0.6
 */
export function cityExpense(city, lifestyle = "medium", arrangement = "single") {
  if (!city?.costs) return null;
  const tier = LIFESTYLES.includes(lifestyle) ? lifestyle : "medium";
  const categories = {};
  for (const key of CATEGORIES) {
    const value = Number(city.costs[key]?.[tier]) || 0;
    categories[key] = key === "rent" && arrangement === "shared" ? Math.round(value * SHARED_RENT_FACTOR) : value;
  }
  const total = CATEGORIES.reduce((sum, key) => sum + categories[key], 0);
  return { categories, total, lifestyle: tier, arrangement: arrangement === "shared" ? "shared" : "single" };
}

/* ---------- Salary ---------- */

/**
 * Monthly gross pay from a job's salary.
 * New data: {min, max, period: "month"|"year"}. We use the MINIMUM, so a job is never
 * recommended on the strength of pay only the top of the range gets.
 * Legacy data is a bare number with no period: ₹1,00,000 or more is read as annual.
 */
export function monthlyGross(salary) {
  if (salary == null || salary === "") return null;
  if (typeof salary === "object") {
    const amount = Number(salary.min ?? salary.max);
    if (!Number.isFinite(amount) || amount <= 0) return null;
    return { monthly: salary.period === "year" ? amount / 12 : amount, period: salary.period === "year" ? "year" : "month", assumed: false };
  }
  const raw = Number(String(salary).replace(/[^\d.]/g, ""));
  if (!Number.isFinite(raw) || raw <= 0) return null;
  const annual = raw >= 100000;
  return { monthly: annual ? raw / 12 : raw, period: annual ? "year" : "month", assumed: true };
}

// Income tax, new regime, FY 2025-26 (Budget 2025). Slab floors in ₹ per year.
export const TAX_SLABS = [
  [0, 0],
  [400000, 0.05],
  [800000, 0.1],
  [1200000, 0.15],
  [1600000, 0.2],
  [2000000, 0.25],
  [2400000, 0.3],
];
export const STANDARD_DEDUCTION = 75000;
export const REBATE_LIMIT = 1200000;
export const CESS = 0.04;

function slabTax(taxable) {
  let tax = 0;
  for (let i = 0; i < TAX_SLABS.length; i += 1) {
    const [floor, rate] = TAX_SLABS[i];
    const ceiling = TAX_SLABS[i + 1]?.[0] ?? Infinity;
    if (taxable > floor) tax += (Math.min(taxable, ceiling) - floor) * rate;
  }
  return tax;
}

/**
 * Annual income tax under the new regime, including the 87A rebate (nil up to ₹12L taxable),
 * marginal relief just above it, and 4% cess. Surcharge (above ₹50L) is not modelled.
 */
export function annualIncomeTax(annualGross) {
  const taxable = Math.max(0, annualGross - STANDARD_DEDUCTION);
  if (taxable <= REBATE_LIMIT) return 0;
  const tax = Math.min(slabTax(taxable), taxable - REBATE_LIMIT);
  return Math.round(tax * (1 + CESS));
}

// Professional tax is a state levy. These states charge about ₹200 a month at fresher salaries.
const PT_STATES = new Set([
  "Karnataka", "Maharashtra", "Telangana", "Tamil Nadu", "West Bengal", "Gujarat",
  "Madhya Pradesh", "Kerala", "Odisha", "Bihar", "Andhra Pradesh", "Assam",
]);
export const PROFESSIONAL_TAX = 200;

export function professionalTax(state, monthly) {
  return PT_STATES.has(state) && monthly > 15000 ? PROFESSIONAL_TAX : 0;
}

/**
 * Estimated monthly in-hand pay.
 * gross − employee EPF (12% of basic, basic assumed 50% of gross) − professional tax − income tax/12.
 * Internship stipends are taken as-is.
 */
export function estimateInHand(gross, { kind = "job", state = "" } = {}) {
  if (!Number.isFinite(gross) || gross <= 0) return null;
  if (kind === "internship") {
    return { gross, epf: 0, professionalTax: 0, incomeTax: 0, inHand: Math.round(gross), stipend: true };
  }
  const epf = Math.round(gross * 0.5 * 0.12);
  const pt = professionalTax(state, gross);
  const incomeTax = Math.round(annualIncomeTax(gross * 12) / 12);
  return { gross: Math.round(gross), epf, professionalTax: pt, incomeTax, inHand: Math.round(gross - epf - pt - incomeTax), stipend: false };
}

/* ---------- Classification (specialfeature3.png) ---------- */

/**
 * @param {object} args
 * @param {{kind?: "job"|"internship", mode: "onsite"|"hybrid"|"remote", cityIds?: string[], salary: any}} args.job
 * @param {{cityId?: string, lifestyle?: string, arrangement?: string, savingsBufferPct?: number}} args.user
 * @param {Record<string, object>} args.cities  city records by id
 * @returns {{kind: "remote"|"same_city"|"recommended"|"not_recommended"|"unknown", reason: string, ...}}
 */
export function classifyJob({ job, user = {}, cities = {} }) {
  const lifestyle = user.lifestyle || "medium";
  const arrangement = user.arrangement || "single";
  const bufferPct = Number.isFinite(Number(user.savingsBufferPct)) ? Number(user.savingsBufferPct) : DEFAULT_BUFFER_PCT;
  const jobCityIds = job.cityIds || [];
  const pay = monthlyGross(job.salary);

  if (job.mode === "remote") {
    return withMoney({ kind: "remote", reason: "Remote role: you can keep living where you are." }, { pay, job, city: cities[user.cityId], lifestyle, arrangement, bufferPct });
  }
  if (user.cityId && jobCityIds.includes(user.cityId)) {
    return withMoney({ kind: "same_city", reason: "This role is in your city, so there is no moving cost." }, { pay, job, city: cities[user.cityId], lifestyle, arrangement, bufferPct });
  }

  // Different city: pick the cheapest listed city we have data for (the learner can choose that office).
  const options = jobCityIds
    .map((id) => cities[id])
    .filter(Boolean)
    .map((city) => ({ city, expense: cityExpense(city, lifestyle, arrangement) }))
    .sort((a, b) => a.expense.total - b.expense.total);

  if (!pay || !options.length) {
    return { kind: "unknown", reason: !pay ? "The salary isn't listed, so we can't check it." : "We don't have cost data for this city yet." };
  }

  const { city } = options[0];
  const money = moneyFor({ pay, job, city, lifestyle, arrangement, bufferPct });
  const recommended = money.surplus >= 0;
  return {
    kind: recommended ? "recommended" : "not_recommended",
    reason: recommended
      ? `Estimated in-hand pay covers ${lifestyle} living costs in ${city.name} and leaves your ${bufferPct}% savings target.`
      : `Estimated in-hand pay is short of ${lifestyle} living costs in ${city.name} plus your ${bufferPct}% savings target.`,
    ...money,
  };
}

function moneyFor({ pay, job, city, lifestyle, arrangement, bufferPct }) {
  const expense = cityExpense(city, lifestyle, arrangement);
  const takeHome = estimateInHand(pay.monthly, { kind: job.kind, state: city.state });
  const buffer = Math.round((takeHome.inHand * bufferPct) / 100);
  return {
    cityId: city.id,
    cityName: city.name,
    expense,
    takeHome,
    buffer,
    bufferPct,
    salaryPeriod: pay.period,
    periodAssumed: pay.assumed,
    surplus: takeHome.inHand - expense.total - buffer,
    estimated: true,
  };
}

function withMoney(result, { pay, job, city, lifestyle, arrangement, bufferPct }) {
  if (!pay || !city) return result;
  return { ...result, ...moneyFor({ pay, job, city, lifestyle, arrangement, bufferPct }) };
}

/**
 * Pay needed to live in a city: the monthly gross whose estimated in-hand covers
 * expenses plus the savings target. Found by bisection on estimateInHand.
 */
export function salaryNeeded(city, { lifestyle = "medium", arrangement = "single", savingsBufferPct = DEFAULT_BUFFER_PCT } = {}) {
  const expense = cityExpense(city, lifestyle, arrangement);
  if (!expense) return null;
  const target = (gross) => {
    const { inHand } = estimateInHand(gross, { state: city.state });
    return inHand - (inHand * savingsBufferPct) / 100 - expense.total;
  };
  let low = expense.total;
  let high = expense.total * 4;
  for (let i = 0; i < 40; i += 1) {
    const mid = (low + high) / 2;
    if (target(mid) >= 0) high = mid;
    else low = mid;
  }
  const monthly = Math.ceil(high / 100) * 100;
  return { monthlyGross: monthly, annualCtc: monthly * 12, expense };
}

/** Find a city by id, name or a known alias ("Bangalore" → bengaluru). */
export function findCity(cities, query) {
  const q = String(query || "").trim().toLowerCase();
  if (!q) return null;
  return (
    cities.find((city) => city.id === q || city.name.toLowerCase() === q || (city.aliases || []).includes(q)) ||
    cities.find((city) => city.name.toLowerCase().startsWith(q)) ||
    null
  );
}
