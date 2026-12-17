import { Link, NavLink, useLocation } from "react-router-dom";
import { useEffect, useState } from "react";
import NotificationBell from "./NotificationBell";
import { inSection } from "./navSections";
const logo = "/udyampath-logo.svg";

const links = [
  { to: "/explore", label: "Courses", section: "courses" },
  { to: "/jobs", label: "Opportunity", section: "jobs" },
  { to: "/toolspage", label: "Tools", section: "tools" },
  { to: "/notespage", label: "Notes", section: "notes" },
  { to: "/simulator", label: "Simulator", section: "simulator" },
];

export default function Header({ user, onLogin, onLogout }) {
  const { pathname } = useLocation();
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 20);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  if (pathname === "/recruiter") return null;

  const className = ["app-header", scrolled ? "is-scrolled" : ""]
    .filter(Boolean)
    .join(" ");

  return (
    <header className={className}>
      <div className="app-header-inner">
        <Link to="/homepage" aria-label="UdyamPath home">
          <img className="app-logo" src={logo} alt="UdyamPath" />
        </Link>
        <nav className="shell-nav" aria-label="Primary">
          {links.map((link) => (
            <NavLink
              key={link.to}
              to={link.to}
              className={inSection(pathname, link.section) ? "shell-nav-link active" : "shell-nav-link"}
              aria-current={inSection(pathname, link.section) ? "page" : undefined}
            >
              {link.label}
            </NavLink>
          ))}
          {user ? (
            <>
              <NavLink to="/profile" className="shell-nav-link">
                Profile
              </NavLink>
              <button type="button" className="shell-logout" onClick={onLogout}>
                Logout
              </button>
            </>
          ) : (
            <button type="button" className="shell-login" onClick={() => onLogin("login")}>
              Login
            </button>
          )}
        </nav>
        <NotificationBell user={user} />
      </div>
    </header>
  );
}
