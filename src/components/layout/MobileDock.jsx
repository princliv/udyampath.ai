import { useEffect, useRef, useState } from "react";
import { Link, NavLink, useLocation } from "react-router-dom";
import { BookOpen, Briefcase, Home, User, Wrench } from "lucide-react";
import { inSection } from "./navSections";

// The five dock slots from DESIGN_PRINCIPLES §8; Notes, Simulator and My learning live in the profile menu.
const DOCK = [
  { to: "/homepage", label: "Home", section: "home", Icon: Home },
  { to: "/explore", label: "Courses", section: "courses", Icon: BookOpen },
  { to: "/jobs", label: "Jobs", section: "jobs", Icon: Briefcase },
  { to: "/toolspage", label: "Tools", section: "tools", Icon: Wrench },
];

export default function MobileDock({ user, onLogin, onLogout }) {
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const menuRef = useRef(null);
  const hidden = pathname === "/recruiter" || pathname === "/login" || pathname === "/signup";

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!open) return undefined;
    const onPointer = (event) => {
      if (menuRef.current && !menuRef.current.contains(event.target)) setOpen(false);
    };
    document.addEventListener("mousedown", onPointer);
    document.addEventListener("touchstart", onPointer);
    return () => {
      document.removeEventListener("mousedown", onPointer);
      document.removeEventListener("touchstart", onPointer);
    };
  }, [open]);

  if (hidden) return null;

  return (
    <nav className="mobile-dock" aria-label="Mobile">
      <div className="mobile-dock-group" ref={menuRef}>
        {DOCK.map(({ to, label, section, Icon }) => (
          <NavLink
            key={to}
            to={to}
            aria-label={label}
            className={inSection(pathname, section) ? "active" : undefined}
            aria-current={inSection(pathname, section) ? "page" : undefined}
          >
            <Icon size={20} aria-hidden="true" />
            <span>{label}</span>
          </NavLink>
        ))}
        {user ? (
          <button type="button" aria-label="Profile options" aria-expanded={open} onClick={() => setOpen((value) => !value)}>
            <User size={20} aria-hidden="true" />
            <span>Profile</span>
          </button>
        ) : (
          <button type="button" aria-label="Login" onClick={() => onLogin("login")}>
            <User size={20} aria-hidden="true" />
            <span>Login</span>
          </button>
        )}
      </div>
      {user && open ? (
        <div className="mobile-dock-menu">
          <Link to="/profile" onClick={() => setOpen(false)}>
            My Profile
          </Link>
          <Link to="/learn" onClick={() => setOpen(false)}>
            My learning
          </Link>
          <Link to="/simulator" onClick={() => setOpen(false)}>
            Job simulator
          </Link>
          <Link to="/notespage" onClick={() => setOpen(false)}>
            Notes
          </Link>
          <button
            type="button"
            onClick={() => {
              setOpen(false);
              onLogout();
            }}
          >
            Logout
          </button>
        </div>
      ) : null}
    </nav>
  );
}
