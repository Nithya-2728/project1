import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api } from "../api";

const DEMO_ACCOUNTS = [
  { label: "Alice (Student)", email: "alice@college.edu", pw: "student123" },
  { label: "Bob (Finder)", email: "bob@college.edu", pw: "student123" },
  { label: "Officer Sam (Security)", email: "security@college.edu", pw: "security123" },
  { label: "Admin Priya (Admin)", email: "admin@college.edu", pw: "admin123" },
];

export default function LoginPage({ onAuth }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  async function submit(e) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const data = await api("/auth/login", null, {
        method: "POST",
        body: JSON.stringify({ email, password }),
      });
      onAuth(data.access_token, data.user);
      navigate("/dashboard");
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function quickLogin(demoEmail, demoPw) {
    setEmail(demoEmail);
    setPassword(demoPw);
    setError("");
    setLoading(true);
    try {
      const data = await api("/auth/login", null, {
        method: "POST",
        body: JSON.stringify({ email: demoEmail, password: demoPw }),
      });
      onAuth(data.access_token, data.user);
      navigate("/dashboard");
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="auth-box card">
      <h2>Sign in to CampusFind</h2>
      {error && <div className="alert alert-error">{error}</div>}
      <form onSubmit={submit}>
        <div className="form-group">
          <label htmlFor="login-email">College Email</label>
          <input
            id="login-email"
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@college.edu"
          />
        </div>
        <div className="form-group">
          <label htmlFor="login-password">Password</label>
          <input
            id="login-password"
            type="password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </div>
        <button className="btn" type="submit" disabled={loading} style={{ width: "100%" }}>
          {loading ? "Signing in..." : "Sign in"}
        </button>
      </form>

      <div style={{ marginTop: "1.25rem", borderTop: "1px solid var(--border)", paddingTop: "1rem" }}>
        <small style={{ color: "var(--text-muted)" }}>Demo Accounts (seeded DB):</small>
        <div className="demo-pills">
          {DEMO_ACCOUNTS.map((acc) => (
            <button
              key={acc.email}
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => quickLogin(acc.email, acc.pw)}
            >
              {acc.label}
            </button>
          ))}
        </div>
      </div>

      <p style={{ marginTop: "1rem", fontSize: "0.9rem" }}>
        New student? <Link to="/register">Create an account</Link>
      </p>
    </div>
  );
}
