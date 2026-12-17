import { Globe, HelpCircle, MapPin, TrendingDown, TrendingUp } from "lucide-react";
import { formatMoney } from "../../lib/money";
import { CATEGORIES } from "../cost-of-living/lib/affordability";

export const CATEGORY_LABEL = {
  rent: "Rent",
  food: "Food",
  transport: "Transport",
  utilities: "Utilities",
  misc: "Misc",
  other: "Other",
};

const rupees = (value) => formatMoney(value).replace("/mo", "");

/** Salary as Indian readers expect it: "₹4.5–6 LPA" or "₹15,000–20,000/mo". */
export function salaryLabel(salary) {
  if (!salary) return "Salary not listed";
  const { min, max, period } = salary;
  if (period === "year") {
    const lpa = (value) => (value / 100000).toFixed(value % 100000 ? 1 : 0).replace(/\.0$/, "");
    return min === max || !max ? `₹${lpa(min)} LPA` : `₹${lpa(min)}–${lpa(max)} LPA`;
  }
  return min === max || !max ? `${rupees(min)}/mo` : `${rupees(min)}–${rupees(max).replace("₹", "")}/mo`;
}

/** DESIGN_PRINCIPLES §2.5: icon + text, never colour alone. */
export function AffordabilityChip({ fit }) {
  if (!fit) return null;
  const amount = Number.isFinite(fit.surplus) ? formatMoney(Math.abs(fit.surplus)) : "";
  const look = {
    remote: { cls: "jb-chip--info", icon: Globe, text: "Remote" },
    same_city: { cls: "jb-chip--info", icon: MapPin, text: "Your city" },
    recommended: { cls: "jb-chip--good", icon: TrendingUp, text: `Recommended · +${amount}` },
    not_recommended: { cls: "jb-chip--bad", icon: TrendingDown, text: `Not recommended · −${amount}` },
    unknown: { cls: "jb-chip--neutral", icon: HelpCircle, text: "Can't check yet" },
  }[fit.kind];
  const Icon = look.icon;
  return (
    <span className={`jb-chip ${look.cls}`}>
      <Icon size={14} strokeWidth={1.75} aria-hidden="true" />
      {look.text}
    </span>
  );
}

function Row({ label, value, strong, minus }) {
  return (
    <div className={strong ? "jb-line jb-line--strong" : "jb-line"}>
      <span>{label}</span>
      <span>{minus && value > 0 ? "−" : ""}{rupees(value)}</span>
    </div>
  );
}

/** The "Why?" breakdown: estimated in-hand vs. the city's monthly costs (DESIGN_PRINCIPLES §7 AffordabilityPanel). */
export function AffordabilityPanel({ fit, city }) {
  if (!fit?.takeHome || !fit.expense) {
    return <p className="jb-muted">{fit?.reason || "No breakdown available."}</p>;
  }
  const { takeHome, expense, buffer, bufferPct, surplus } = fit;
  const total = expense.total;
  const summary = `Estimated in-hand ${rupees(takeHome.inHand)} a month against ${rupees(total)} of ${expense.lifestyle} living costs in ${fit.cityName}, plus ${rupees(buffer)} savings. ${surplus >= 0 ? `Surplus ${rupees(surplus)}.` : `Shortfall ${rupees(-surplus)}.`}`;
  return (
    <div className="jb-panel">
      <p className="jb-reason">{fit.reason}</p>
      <div className="jb-panel-grid">
        <div>
          <h4>Estimated in-hand pay</h4>
          <Row label={takeHome.stipend ? "Stipend" : "Gross (lowest in range)"} value={takeHome.gross} />
          {!takeHome.stipend ? (
            <>
              <Row label="EPF (12% of basic)" value={takeHome.epf} minus />
              <Row label="Professional tax" value={takeHome.professionalTax} minus />
              <Row label="Income tax (new regime)" value={takeHome.incomeTax} minus />
            </>
          ) : null}
          <Row label="In-hand" value={takeHome.inHand} strong />
        </div>
        <div>
          <h4>
            Living in {fit.cityName} · {expense.lifestyle}, {expense.arrangement === "shared" ? "shared flat" : "living alone"}
          </h4>
          <div className="jb-stack" role="img" aria-label={summary}>
            {CATEGORIES.map((key) => (
              <span key={key} className={`jb-seg jb-seg--${key}`} style={{ width: `${(expense.categories[key] / total) * 100}%` }} />
            ))}
          </div>
          <ul className="jb-legend">
            {CATEGORIES.map((key) => (
              <li key={key}>
                <span className={`jb-dot jb-seg--${key}`} aria-hidden="true" />
                {CATEGORY_LABEL[key]} <span className="jb-num">{rupees(expense.categories[key])}</span>
              </li>
            ))}
          </ul>
          <Row label="Monthly costs" value={total} strong />
          <Row label={`Savings target (${bufferPct}%)`} value={buffer} />
        </div>
      </div>
      <div className={surplus >= 0 ? "jb-result jb-result--good" : "jb-result jb-result--bad"}>
        {surplus >= 0 ? <TrendingUp size={18} strokeWidth={1.75} aria-hidden="true" /> : <TrendingDown size={18} strokeWidth={1.75} aria-hidden="true" />}
        {surplus >= 0 ? `About ${rupees(surplus)} left each month after costs and savings` : `About ${rupees(-surplus)} short each month`}
        <span className="jb-muted"> · estimated</span>
      </div>
      <details className="jb-how">
        <summary>How we calculate</summary>
        <p>
          In-hand = gross − EPF (12% of a basic assumed at 50% of gross) − state professional tax − income tax under the FY 2025-26 new regime
          (₹75,000 standard deduction, no tax up to ₹12 lakh taxable, 4% cess). Stipends are used as they are. Costs are for one person; a shared flat
          counts 60% of the rent.
          {fit.periodAssumed ? " This listing doesn't say if pay is monthly or yearly, so we assumed." : ""}
        </p>
        {city ? (
          <p className="jb-source">
            Source: {city.sources?.join("; ")} · updated {new Date(city.updatedAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}
            {city.verified === false ? " · unverified estimate" : ""}
          </p>
        ) : null}
      </details>
    </div>
  );
}
