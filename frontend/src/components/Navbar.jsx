import { Bell, ClipboardList, Compass, LayoutGrid, LogOut, Map, Menu, Search, Shield, X } from "lucide-react";
import { useState } from "react";
import { Link, NavLink } from "react-router-dom";

const primaryLinks = [
  { to: "/dashboard", label: "Overview", icon: LayoutGrid },
  { to: "/report/lost", label: "Report Lost", icon: Search },
  { to: "/report/found", label: "Report Found", icon: Compass },
  { to: "/claims", label: "Claims", icon: ClipboardList },
  { to: "/map", label: "Campus Map", icon: Map },
];

export default function Navbar({ user, unreadCount, onLogout }) {
  const [expanded, setExpanded] = useState(false);
  const close = () => setExpanded(false);
  const links = user?.role === "admin" || user?.role === "security"
    ? [...primaryLinks, { to: "/security", label: "Security", icon: Shield }]
    : primaryLinks;
  const initials = user?.name?.trim().split(/\s+/).slice(0, 2).map((word) => word[0]).join("");

  return (
    <header className="navbar">
      <div className="navbar-inner">
        <Link to={user ? "/dashboard" : "/login"} className="navbar-brand" onClick={close}>
          <span className="brand-mark"><Compass size={21} aria-hidden="true" /></span>
          CampusFind
        </Link>
        {user ? (
          <>
            <nav id="primary-navigation" className={`navbar-links navbar-primary${expanded ? " is-expanded" : ""}`} aria-label="Primary navigation">
              {links.map(({ to, label, icon: Icon }) => (
                <NavLink to={to} key={to} onClick={close}>
                  <Icon size={16} aria-hidden="true" />
                  {label}
                </NavLink>
              ))}
              {user.role === "admin" && <NavLink to="/admin" onClick={close}>Admin</NavLink>}
            </nav>
            <div className="nav-user">
              <Link to="/dashboard#activity" className="nav-icon" aria-label={`Notifications, ${unreadCount} unread`}>
                <Bell size={19} aria-hidden="true" />
                {unreadCount > 0 && <span className="nav-unread">{unreadCount}</span>}
              </Link>
              <span className="nav-avatar" aria-label={user.name} title={user.name}>{initials}</span>
              <button type="button" className="nav-icon" aria-label="Sign out" title="Sign out"
                onClick={() => { close(); onLogout(); }}>
                <LogOut size={18} aria-hidden="true" />
              </button>
              <button type="button" className="nav-icon nav-toggle" aria-label={expanded ? "Close menu" : "Open menu"}
                aria-expanded={expanded} aria-controls="primary-navigation" onClick={() => setExpanded(!expanded)}>
                {expanded ? <X size={21} aria-hidden="true" /> : <Menu size={21} aria-hidden="true" />}
              </button>
            </div>
          </>
        ) : (
          <nav className="navbar-links navbar-guest" aria-label="Account navigation">
            <NavLink to="/login">Sign in</NavLink>
            <NavLink to="/register">Create account</NavLink>
          </nav>
        )}
      </div>
    </header>
  );
}
