import { NavLink } from "react-router-dom";

const TABS = [
  { to: "/explore", label: "Courses" },
  { to: "/specializations", label: "Specializations" },
  { to: "/learn", label: "My learning" },
];

/**
 * The Learn section's tab bar (PLAN §8 V3). Each tab is its own URL, so refresh and deep links work
 * without a ?tab= parameter (DECISIONS D42).
 */
export default function CatalogTabs() {
  return (
    <nav className="learn-tabs" aria-label="Learn">
      {TABS.map((tab) => (
        <NavLink key={tab.to} to={tab.to} end className={({ isActive }) => (isActive ? "learn-tab is-active" : "learn-tab")}>
          {tab.label}
        </NavLink>
      ))}
    </nav>
  );
}
