import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api";
import AuthImage from "../components/AuthImage";

export default function DashboardPage({ token, onRefreshNotifications }) {
  const [reports, setReports] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  async function load() {
    setLoading(true);
    setError("");
    try {
      const [repData, notifData] = await Promise.all([
        api("/reports/mine", token),
        api("/notifications", token),
      ]);
      setReports(repData.reports || []);
      setNotifications(notifData.notifications || []);
      onRefreshNotifications?.(notifData.unread_count || 0);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, [token]);

  async function markRead(id) {
    await api(`/notifications/${id}/read`, token, { method: "PATCH" });
    load();
  }

  async function cancelReport(id) {
    try {
      await api(`/reports/${id}/cancel`, token, { method: "POST" });
      load();
    } catch (err) {
      setError(err.message);
    }
  }

  if (loading) return <div className="card">Loading dashboard...</div>;

  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "1rem", marginBottom: "1rem" }}>
        <h1 style={{ margin: 0 }}>My Dashboard</h1>
        <div style={{ display: "flex", gap: "0.75rem" }}>
          <Link to="/report/lost" className="btn">Report Lost Item</Link>
          <Link to="/report/found" className="btn btn-secondary">Report Found Item</Link>
        </div>
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      <div className="grid-3" style={{ marginBottom: "1.25rem" }}>
        <div className="kpi-card">
          <div className="kpi-label">My Reports</div>
          <div className="kpi-value">{reports.length}</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Matched / Active</div>
          <div className="kpi-value">{reports.filter((r) => ["open", "matched", "claimed"].includes(r.status)).length}</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Returned</div>
          <div className="kpi-value">{reports.filter((r) => r.status === "returned").length}</div>
        </div>
      </div>

      <div className="grid-2">
        <div className="card">
          <h2 style={{ marginTop: 0 }}>My Reports</h2>
          {reports.length === 0 ? (
            <p style={{ color: "var(--text-muted)" }}>You have not submitted any lost or found reports yet.</p>
          ) : (
            reports.map((r) => (
              <div key={r.id} style={{ borderBottom: "1px solid var(--border)", padding: "0.85rem 0" }}>
                <div style={{ display: "flex", justifyContent: "space-between", gap: "0.5rem", alignItems: "center" }}>
                  <strong>[{r.kind}] {r.title}</strong>
                  <span className={`badge badge-${r.status}`}>{r.status}</span>
                </div>
                <p style={{ margin: "0.35rem 0", fontSize: "0.9rem", color: "var(--text-muted)" }}>
                  {r.category} • {r.location_name} • AI: <span className={`badge badge-${r.embedding_state}`}>{r.embedding_state}</span>
                </p>
                {r.has_photo && (
                  <div style={{ maxWidth: 220, margin: "0.5rem 0" }}>
                    <AuthImage src={r.photo_url} alt={r.title} token={token} />
                  </div>
                )}
                <div style={{ display: "flex", gap: "0.5rem", marginTop: "0.5rem" }}>
                  <Link to={`/reports/${r.id}/matches`} className="btn btn-sm">
                    View Matches
                  </Link>
                  {["open", "matched"].includes(r.status) && (
                    <button type="button" className="btn btn-secondary btn-sm" onClick={() => cancelReport(r.id)}>
                      Cancel
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>

        <div className="card">
          <h2 style={{ marginTop: 0 }}>Notifications</h2>
          {notifications.length === 0 ? (
            <p style={{ color: "var(--text-muted)" }}>No match notifications yet.</p>
          ) : (
            notifications.map((n) => (
              <div
                key={n.id}
                style={{
                  borderBottom: "1px solid var(--border)",
                  padding: "0.75rem 0",
                  opacity: n.read_at ? 0.7 : 1,
                }}
              >
                <p style={{ margin: "0 0 0.4rem" }}>{n.message}</p>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: "0.82rem", color: "var(--text-muted)" }}>
                  <span>Email: {n.email_state}</span>
                  {!n.read_at && (
                    <button type="button" className="btn btn-secondary btn-sm" onClick={() => markRead(n.id)}>
                      Mark read
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
