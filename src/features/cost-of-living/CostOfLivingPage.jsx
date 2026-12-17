import { useMemo, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { Calculator, Info, Plus, Table2, X } from "lucide-react";
import { formatMoney } from "../../lib/money";
import { useCities } from "../jobs/data";
import { cityExpense, findCity, LIFESTYLES, salaryNeeded } from "./lib/affordability";
import { CATEGORY_LABEL, CHART_ORDER } from "./chartOrder";
import { dataAge } from "./dataAge";
import "./cost.css";

const rupees = (value) => formatMoney(value).replace("/mo", "");
const pct = (part, whole) => (whole ? Math.round((part / whole) * 100) : 0);
const lpa = (annual) => `₹${(annual / 100000).toFixed(1).replace(/\.0$/, "")} LPA`;

/* ---------- Donut: one city's breakdown (≤ 6 slices, DESIGN_PRINCIPLES §2.6) ---------- */
function Donut({ expense, cityName }) {
  const [hover, setHover] = useState(null);
  const total = expense.total;
  const size = 220;
  const r = 84;
  const stroke = 28;
  const circumference = 2 * Math.PI * r;
  const gap = 2; // 2px surface gap between segments
  let offset = 0;
  const active = hover ? { key: hover, value: expense.categories[hover] } : null;
  return (
    <figure className="col-donut">
      <svg viewBox={`0 0 ${size} ${size}`} role="img" aria-label={`${cityName}: ${CHART_ORDER.map((key) => `${CATEGORY_LABEL[key]} ${rupees(expense.categories[key])}`).join(", ")}. Total ${rupees(total)} a month.`}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--n-100)" strokeWidth={stroke} />
        {CHART_ORDER.map((key) => {
          const value = expense.categories[key];
          const length = (value / total) * circumference;
          const segment = (
            <circle
              key={key}
              cx={size / 2}
              cy={size / 2}
              r={r}
              fill="none"
              className={`col-arc col-fill--${key}`}
              strokeWidth={hover === key ? stroke + 6 : stroke}
              strokeDasharray={`${Math.max(length - gap, 0)} ${circumference}`}
              strokeDashoffset={-offset}
              transform={`rotate(-90 ${size / 2} ${size / 2})`}
              onMouseEnter={() => setHover(key)}
              onMouseLeave={() => setHover(null)}
            />
          );
          offset += length;
          return segment;
        })}
        <text x="50%" y="46%" textAnchor="middle" className="col-donut-label">{active ? CATEGORY_LABEL[active.key] : "Per month"}</text>
        <text x="50%" y="58%" textAnchor="middle" className="col-donut-value">{rupees(active ? active.value : total)}</text>
        {active ? <text x="50%" y="68%" textAnchor="middle" className="col-donut-label">{pct(active.value, total)}%</text> : null}
      </svg>
      <figcaption className="sr-only">Monthly cost breakdown for {cityName}</figcaption>
    </figure>
  );
}

/* ---------- Compare: one horizontal stacked bar per city (§2.6) ---------- */
function CompareBars({ rows }) {
  const [tip, setTip] = useState(null);
  const max = Math.max(...rows.map((row) => row.expense.total), 1);
  return (
    <div className="col-compare" onMouseLeave={() => setTip(null)}>
      {rows.map(({ city, expense }) => (
        <div className="col-bar-row" key={city.id}>
          <span className="col-bar-name">{city.name}</span>
          <div className="col-bar-track">
            <div className="col-bar" style={{ width: `${(expense.total / max) * 100}%` }}>
              {CHART_ORDER.map((key) => (
                <span
                  key={key}
                  className={`col-seg col-fill--${key}`}
                  style={{ flexGrow: expense.categories[key] }}
                  onMouseEnter={() => setTip({ city: city.name, key, value: expense.categories[key], total: expense.total })}
                />
              ))}
            </div>
            <span className="col-bar-total">{rupees(expense.total)}</span>
          </div>
        </div>
      ))}
      <p className="col-tip" aria-live="polite">
        {tip ? `${tip.city} · ${CATEGORY_LABEL[tip.key]}: ${rupees(tip.value)} (${pct(tip.value, tip.total)}%)` : "Hover a segment for its amount."}
      </p>
    </div>
  );
}

function Legend() {
  return (
    <ul className="col-legend" aria-label="Categories">
      {CHART_ORDER.map((key) => (
        <li key={key}><span className={`col-swatch col-fill--${key}`} aria-hidden="true" />{CATEGORY_LABEL[key]}</li>
      ))}
    </ul>
  );
}

function Segmented({ label, value, options, onChange }) {
  return (
    <fieldset className="col-seg-control">
      <legend>{label}</legend>
      <div>
        {options.map(([key, text]) => (
          <label key={key} className={value === key ? "is-on" : ""}>
            <input type="radio" name={label} value={key} checked={value === key} onChange={() => onChange(key)} />
            {text}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function SourceLine({ cities }) {
  return (
    <p className="col-source">
      <Info size={14} strokeWidth={1.75} aria-hidden="true" />
      {cities.map((city) => `${city.name}: ${city.sources?.[0] || "unknown source"}${city.verified === false ? " (unverified estimate)" : ""}, ${dataAge(city)}`).join(" · ")}
    </p>
  );
}

/** /cost-of-living and /cost-of-living/:city — Expense Dashboard (PLAN §3.4, DESIGN_PRINCIPLES §8). */
export default function CostOfLivingPage() {
  const { city: cityParam } = useParams();
  const [params, setParams] = useSearchParams();
  const { data: cities = [], isLoading, error } = useCities();
  const [showTable, setShowTable] = useState(false);
  const [buffer, setBuffer] = useState(10);

  const lifestyle = LIFESTYLES.includes(params.get("life")) ? params.get("life") : "medium";
  const arrangement = params.get("arr") === "single" ? "single" : "shared";
  const asked = cityParam || params.get("city") || "";
  const found = findCity(cities, asked);
  const main = found || findCity(cities, "bengaluru") || cities[0];
  const missing = Boolean(asked) && !found && cities.length > 0;
  const compareIds = (params.get("compare") || "").split(",").filter(Boolean).slice(0, 2);

  const setParam = (key, value) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: true });
  };

  const rows = useMemo(() => {
    if (!main) return [];
    const list = [main, ...compareIds.map((id) => cities.find((city) => city.id === id)).filter((city) => city && city.id !== main.id)];
    return list.map((city) => ({
      city,
      expense: cityExpense(city, lifestyle, arrangement),
      need: salaryNeeded(city, { lifestyle, arrangement, savingsBufferPct: buffer }),
    }));
  }, [main, compareIds.join(","), cities, lifestyle, arrangement, buffer]); // eslint-disable-line react-hooks/exhaustive-deps

  if (isLoading) {
    return <main className="col-page" aria-busy="true"><div className="col-wrap"><div className="col-card col-skeleton" /></div></main>;
  }
  if (error || !main) {
    return <main className="col-page"><div className="col-wrap"><p className="col-error">Couldn't load city costs. Check your connection and refresh.</p></div></main>;
  }

  const [first] = rows;
  const addable = cities.filter((city) => !rows.some((row) => row.city.id === city.id));

  return (
    <main className="col-page">
      <div className="col-wrap">
        <header className="col-hero">
          <p className="col-overline">Cost of living</p>
          <h1>What it really costs to live in {main.name}</h1>
          <p>Monthly costs for one person, by lifestyle. Compare cities before you move for a job.</p>
        </header>
        {missing ? (
          <p className="col-card col-notice" role="status">We don't have cost data for “{asked}” yet, so this shows {main.name}. Pick another city below.</p>
        ) : null}

        <section className="col-controls col-card" aria-label="Choose a city and lifestyle">
          <div className="col-field">
            <label htmlFor="col-city">City</label>
            <select id="col-city" className="col-input" value={main.id} onChange={(e) => setParam("city", e.target.value)}>
              {[1, 2, 3].map((tier) => (
                <optgroup key={tier} label={`Tier ${tier}`}>
                  {cities.filter((city) => city.tier === tier).map((city) => <option key={city.id} value={city.id}>{city.name}</option>)}
                </optgroup>
              ))}
            </select>
          </div>
          <Segmented label="Lifestyle" value={lifestyle} options={[["low", "Low"], ["medium", "Medium"], ["high", "High"]]} onChange={(value) => setParam("life", value === "medium" ? "" : value)} />
          <Segmented label="Living" value={arrangement} options={[["shared", "Shared flat"], ["single", "Alone"]]} onChange={(value) => setParam("arr", value === "shared" ? "" : value)} />
        </section>

        <section className="col-grid" aria-labelledby="col-breakdown">
          <h2 id="col-breakdown" className="sr-only">Breakdown for {main.name}</h2>
          <ul className="col-tiles">
            {CHART_ORDER.map((key) => (
              <li key={key} className="col-tile">
                <span className={`col-swatch col-fill--${key}`} aria-hidden="true" />
                <span className="col-tile-label">{CATEGORY_LABEL[key]}</span>
                <strong>{rupees(first.expense.categories[key])}</strong>
                <span className="col-muted">{pct(first.expense.categories[key], first.expense.total)}% of costs</span>
              </li>
            ))}
            <li className="col-tile col-tile--total">
              <span className="col-tile-label">Total per month</span>
              <strong>{rupees(first.expense.total)}</strong>
              <span className="col-muted">{lifestyle} lifestyle · {arrangement === "shared" ? "shared flat (60% rent)" : "living alone"}</span>
            </li>
          </ul>
          <div className="col-card col-donut-card">
            <Donut expense={first.expense} cityName={main.name} />
            <Legend />
          </div>
        </section>
        <SourceLine cities={[main]} />

        <section className="col-card col-section" aria-labelledby="col-compare-title">
          <div className="col-section-head">
            <h2 id="col-compare-title">Is moving worth it? Compare cities</h2>
            <button type="button" className="col-btn col-btn--ghost" aria-pressed={showTable} onClick={() => setShowTable(!showTable)}>
              <Table2 size={16} strokeWidth={1.75} aria-hidden="true" /> {showTable ? "Show chart" : "Show table"}
            </button>
          </div>
          <div className="col-chips">
            {rows.slice(1).map(({ city }) => (
              <button key={city.id} type="button" className="col-chip" onClick={() => setParam("compare", compareIds.filter((id) => id !== city.id).join(","))} aria-label={`Remove ${city.name} from comparison`}>
                {city.name} <X size={14} strokeWidth={1.75} aria-hidden="true" />
              </button>
            ))}
            {rows.length < 3 ? (
              <label className="col-add">
                <Plus size={16} strokeWidth={1.75} aria-hidden="true" />
                <span className="sr-only">Add a city to compare</span>
                <select className="col-input" value="" onChange={(e) => e.target.value && setParam("compare", [...compareIds, e.target.value].join(","))}>
                  <option value="">Add a city to compare</option>
                  {addable.map((city) => <option key={city.id} value={city.id}>{city.name}</option>)}
                </select>
              </label>
            ) : null}
          </div>

          {showTable ? (
            <div className="col-table-wrap">
              <table className="col-table">
                <caption className="sr-only">Monthly costs by category, {lifestyle} lifestyle</caption>
                <thead>
                  <tr><th scope="col">Category</th>{rows.map(({ city }) => <th scope="col" key={city.id}>{city.name}</th>)}</tr>
                </thead>
                <tbody>
                  {CHART_ORDER.map((key) => (
                    <tr key={key}><th scope="row">{CATEGORY_LABEL[key]}</th>{rows.map(({ city, expense }) => <td key={city.id}>{rupees(expense.categories[key])}</td>)}</tr>
                  ))}
                  <tr className="col-total-row"><th scope="row">Total</th>{rows.map(({ city, expense }) => <td key={city.id}>{rupees(expense.total)}</td>)}</tr>
                </tbody>
              </table>
            </div>
          ) : (
            <>
              <CompareBars rows={rows} />
              <Legend />
            </>
          )}
          {rows.length > 1 ? (
            <p className="col-summary">
              {rows.slice(1).map(({ city, expense }) => {
                const diff = expense.total - first.expense.total;
                return `${city.name} costs ${rupees(Math.abs(diff))} a month ${diff >= 0 ? "more" : "less"} than ${main.name}.`;
              }).join(" ")}
            </p>
          ) : (
            <p className="col-muted">Add up to two cities to see the difference.</p>
          )}
          <SourceLine cities={rows.map((row) => row.city)} />
        </section>

        <section className="col-card col-section" aria-labelledby="col-need-title">
          <div className="col-section-head">
            <h2 id="col-need-title"><Calculator size={20} strokeWidth={1.75} aria-hidden="true" /> Salary you'd need</h2>
            <div className="col-field col-field--inline">
              <label htmlFor="col-buffer">Savings target</label>
              <select id="col-buffer" className="col-input" value={buffer} onChange={(e) => setBuffer(Number(e.target.value))}>
                {[0, 5, 10, 15, 20, 30].map((value) => <option key={value} value={value}>{value}%</option>)}
              </select>
            </div>
          </div>
          <ul className="col-need">
            {rows.map(({ city, need }) => (
              <li key={city.id}>
                <span className="col-tile-label">{city.name}</span>
                <strong>{lpa(need.annualCtc)}</strong>
                <span className="col-muted">≈ {rupees(need.monthlyGross)}/mo gross · estimated</span>
              </li>
            ))}
          </ul>
          <p className="col-muted">
            The gross pay whose estimated in-hand (after EPF, professional tax and new-regime income tax) covers these costs and your savings target. <Link to="/jobs">See jobs that pay this</Link>
          </p>
        </section>

        <section className="col-card col-section">
          <h2>How costs change over time</h2>
          <p className="col-muted">
            We'll chart quarterly changes once the first quarterly update is recorded. Until then we don't show a trend, because we won't draw numbers we haven't measured.
          </p>
        </section>
      </div>
    </main>
  );
}
