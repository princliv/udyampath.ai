import { Link, NavLink, useLocation } from "react-router-dom";
import { useEffect, useState } from "react";
import NotificationBell from "./NotificationBell";
const logo = "/udyampath-logo.svg";

// `match` lists the path prefixes that belong to each section, so the right tab stays highlighted
// on inner pages too (DESIGN_PRINCIPLES §1.2 "always show where you are").
const links = [
  { to: "/explore", label: "Courses", match: ["/explore", "/courses", "/coursepage", "/coursedetail", "/specialization", "/learn", "/module", "/test", "/verify/certificate"] },
  { to: "/jobs", label: "Opportunity", match: ["/jobs", "/jobpage", "/jobDetails", "/intern-apply", "/cost-of-living", "/base", "/basedetails"] },
  { to: "/toolspage", label: "Tools", match: ["/toolspage", "/techInterview", "/hrInterview", "/groupdiscussion", "/placementpapers", "/placeTest", "/communication", "/adaptability", "/timemanage", "/Pdetails", "/projectModal", "/resume-check", "/interview-checklist"] },
  { to: "/notespage", label: "Notes", match: ["/notespage", "/notes", "/flashcards", "/pyqs", "/books"] },
  { to: "/simulator", label: "Simulator", match: ["/simulator", "/job-simulator", "/verify/badge"] },
];

// Prefixes never collide across sections (e.g. "/job-simulator" doesn't start with "/jobs"), so startsWith is enough.
const inSection = (pathname, prefixes) => prefixes.some((prefix) => pathname.startsWith(prefix));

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
              className={inSection(pathname, link.match) ? "shell-nav-link active" : "shell-nav-link"}
              aria-current={inSection(pathname, link.match) ? "page" : undefined}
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
