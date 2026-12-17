import { NavLink } from "react-router-dom";

export default function AdminNav() {
  return (
    <nav className="admin-nav" aria-label="Admin">
      <NavLink to="/admin/credentials" className={({ isActive }) => (isActive ? "admin-nav-link is-active" : "admin-nav-link")}>Credentials</NavLink>
      <NavLink to="/admin/recruiters" className={({ isActive }) => (isActive ? "admin-nav-link is-active" : "admin-nav-link")}>Recruiters</NavLink>
      <NavLink to="/admin/cities" className={({ isActive }) => (isActive ? "admin-nav-link is-active" : "admin-nav-link")}>City costs</NavLink>
    </nav>
  );
}
