import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { doc, setDoc } from "firebase/firestore";
import { BadgeCheck, CircleAlert } from "lucide-react";
import { firestore } from "../../firebase/firebase";
import { useToast } from "../../components/ui";
import { useAuthUser } from "../pathway/api";
import { useCities } from "../jobs/data";
import { cityExpense, CATEGORIES, LIFESTYLES } from "../cost-of-living/lib/affordability";
import { cityRecord, validateCosts } from "../cost-of-living/lib/cityRecord";
import { CATEGORY_LABEL } from "../cost-of-living/chartOrder";
import { dataAge } from "../cost-of-living/dataAge";
import { useIsAdmin } from "./useIsAdmin";
import AdminNav from "./AdminNav";
import "../pathway/pathway.css";

const rupees = (value) => `₹${Math.round(Number(value) || 0).toLocaleString("en-IN")}`;

/** /admin/cities — edit city costs, sources and the verified flag (PLAN §3.4 "Admins can edit city data"). */
export default function CityEditor() {
  const { user, loading } = useAuthUser();
  const { checked, admin } = useIsAdmin(user);
  const { data: cities = [], isLoading } = useCities();
  const client = useQueryClient();
  const toast = useToast();
  const [cityId, setCityId] = useState("");
  const [form, setForm] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const city = cities.find((item) => item.id === cityId) || null;
  const unverified = cities.filter((item) => item.verified === false).length;

  useEffect(() => {
    if (!cityId && cities.length) setCityId((cities.find((item) => item.verified === false) || cities[0]).id);
  }, [cities, cityId]);

  useEffect(() => {
    if (!city) return;
    setForm({
      costs: JSON.parse(JSON.stringify(city.costs)),
      verified: city.verified !== false,
      source: city.verified === false ? "" : city.sources?.[0] || "",
    });
    setError("");
  }, [city]);

  const errors = useMemo(() => (form ? validateCosts(form.costs) : {}), [form]);
  const preview = useMemo(() => (form && city && !Object.keys(errors).length ? cityExpense({ ...city, costs: form.costs }, "medium", "single") : null), [form, city, errors]);

  if (loading || !checked) return <main className="pw-page" aria-busy="true"><div className="pw-wrap"><p className="pw-muted">Checking access…</p></div></main>;
  if (!admin) {
    return (
      <main className="pw-page">
        <div className="pw-narrow pw-card">
          <h1>Admins only</h1>
          <p className="pw-muted">City cost data is edited by project admins.</p>
          <Link className="pw-btn pw-btn--secondary" to="/cost-of-living">See city costs</Link>
        </div>
      </main>
    );
  }

  const setCell = (category, tier, value) => setForm((current) => ({ ...current, costs: { ...current.costs, [category]: { ...current.costs[category], [tier]: value } } }));

  const save = async (event) => {
    event.preventDefault();
    if (Object.keys(errors).length) return setError("Fix the highlighted amounts first.");
    if (form.verified && !form.source.trim()) return setError("Say where the verified numbers come from, so learners can trust them.");
    setSaving(true);
    setError("");
    try {
      await setDoc(doc(firestore, "cities", city.id), cityRecord(city, form));
      await client.invalidateQueries({ queryKey: ["cities"] });
      toast?.push(`${city.name} saved. Learners see the new numbers now.`);
    } catch {
      setError("Couldn't save. Check that your admin claim is active and try again.");
    } finally {
      setSaving(false);
    }
    return undefined;
  };

  return (
    <main className="pw-page">
      <div className="pw-wrap">
        <AdminNav />
        <h1 className="admin-title">City costs</h1>
        <p className="pw-muted">
          {cities.length} cities · {unverified} still unverified estimates. Monthly costs for one person living alone; shared housing uses 60% of rent automatically.
        </p>
        {isLoading || !form || !city ? (
          <p className="pw-muted">Loading cities…</p>
        ) : (
          <form className="pw-card admin-table-wrap" onSubmit={save} noValidate>
            <div className="pw-field">
              <label htmlFor="city-pick">City</label>
              <select id="city-pick" className="pw-input" value={cityId} onChange={(e) => setCityId(e.target.value)}>
                {cities.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name} · Tier {item.tier}{item.verified === false ? " · unverified" : ""}
                  </option>
                ))}
              </select>
              <span className="pw-help">
                Now: {city.sources?.[0]} · {dataAge(city)} · {city.verified === false ? "unverified estimate" : "verified"}
              </span>
            </div>

            <table className="admin-table">
              <caption className="sr-only">Monthly cost by category and lifestyle for {city.name}</caption>
              <thead>
                <tr>
                  <th scope="col">Category</th>
                  {LIFESTYLES.map((tier) => <th scope="col" key={tier}>{tier[0].toUpperCase() + tier.slice(1)} (₹/mo)</th>)}
                </tr>
              </thead>
              <tbody>
                {CATEGORIES.map((category) => (
                  <tr key={category}>
                    <th scope="row">{CATEGORY_LABEL[category]}</th>
                    {LIFESTYLES.map((tier) => {
                      const key = `${category}.${tier}`;
                      return (
                        <td key={tier}>
                          <input
                            className="pw-input"
                            inputMode="numeric"
                            aria-label={`${CATEGORY_LABEL[category]}, ${tier}`}
                            aria-invalid={Boolean(errors[key])}
                            aria-describedby={errors[key] ? `err-${key}` : undefined}
                            value={form.costs[category][tier]}
                            onChange={(e) => setCell(category, tier, e.target.value)}
                          />
                          {errors[key] ? <span id={`err-${key}`} className="pw-error">{errors[key]}</span> : null}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
            {preview ? <p className="pw-muted">Medium lifestyle, living alone: {rupees(preview.total)} a month.</p> : null}

            <div className="pw-field">
              <label htmlFor="city-source">Source</label>
              <input id="city-source" className="pw-input" value={form.source} onChange={(e) => setForm({ ...form, source: e.target.value })} placeholder="e.g. 99acres + Swiggy price check, Dec 2026" />
            </div>
            <label className="pw-option">
              <input type="checkbox" checked={form.verified} onChange={(e) => setForm({ ...form, verified: e.target.checked })} />
              <div>
                <strong>{form.verified ? <><BadgeCheck size={16} strokeWidth={1.75} aria-hidden="true" /> Verified</> : <><CircleAlert size={16} strokeWidth={1.75} aria-hidden="true" /> Unverified estimate</>}</strong>
                <span>Tick only after checking these numbers against real listings and prices.</span>
              </div>
            </label>
            {error ? <p className="pw-error" role="alert">{error}</p> : null}
            <div className="pw-actions">
              <Link className="pw-btn pw-btn--secondary" to={`/cost-of-living/${city.id}`}>Preview on the dashboard</Link>
              <button type="submit" className="pw-btn pw-btn--primary" disabled={saving}>{saving ? "Saving…" : `Save ${city.name}`}</button>
            </div>
          </form>
        )}
      </div>
    </main>
  );
}
