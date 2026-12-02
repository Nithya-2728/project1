import { Link, NavLink } from "react-router-dom";

export default function Navbar({ user, unreadCount, onLogout }) {
  return (
    <header className="navbar">
      <Link to="/dashboard" className="navbar-brand">
        <span>CampusFind</span>
      </Link>

      {user ? (
        <>
          <nav className="navbar-links" aria-label="Primary Navigation">
            <NavLink to="/dashboard">
              Dashboard {unreadCount > 0 ? `(${unreadCount})` : ""}
            </NavLink>
            <NavLink to="/report/lost">Report Lost</NavLink>
            <NavLink to="/report/found">Report Found</NavLink>
            <NavLink to="/claims">Claims</NavLink>
            <NavLink to="/map">Campus Map</NavLink>
            {(user.role === "security" || user.role === "admin") && (
              <NavLink to="/security">Security Desk</NavLink>
            )}
            {user.role === "admin" && <NavLink to="/admin">Admin</NavLink>}
          </nav>

          <div className="nav-user">
            <span>
              {user.name} <span className="badge badge-open">{user.role}</span>
            </span>
            <button type="button" className="btn btn-secondary btn-sm" onClick={onLogout}>
              Sign out
            </button>
          </div>
        </>
      ) : (
        <nav className="navbar-links">
          <NavLink to="/login">Sign in</NavLink>
          <NavLink to="/register">Register</NavLink>
        </nav>
      )}
    </header>
  );
}
