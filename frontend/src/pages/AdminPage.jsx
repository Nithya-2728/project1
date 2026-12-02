import { useEffect, useState } from "react";
import {
  ArcElement,
  BarElement,
  CategoryScale,
  Chart as ChartJS,
  Legend,
  LinearScale,
  Tooltip,
} from "chart.js";
import { Bar, Doughnut } from "react-chartjs-2";
import { api } from "../api";

ChartJS.register(CategoryScale, LinearScale, BarElement, ArcElement, Tooltip, Legend);

export default function AdminPage({ token }) {
  const [analytics, setAnalytics] = useState(null);
  const [users, setUsers] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);
  const [locName, setLocName] = useState("");
  const [locLat, setLocLat] = useState("");
  const [locLon, setLocLon] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  async function load() {
    setLoading(true);
    setError("");
    try {
      const [an, us, au] = await Promise.all([
        api("/admin/analytics", token),
        api("/admin/users", token),
        api("/admin/audit", token),
      ]);
      setAnalytics(an);
      setUsers(us.users || []);
      setAuditLogs(au.logs || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, [token]);

  async function updateUser(userId, patch) {
    try {
      await api(`/admin/users/${userId}`, token, {
        method: "PATCH",
        body: JSON.stringify(patch),
      });
      load();
    } catch (err) {
      setError(err.message);
    }
  }

  async function addLocation(e) {
    e.preventDefault();
    setError("");
    try {
      await api("/admin/locations", token, {
        method: "POST",
        body: JSON.stringify({
          name: locName,
          latitude: parseFloat(locLat),
          longitude: parseFloat(locLon),
        }),
      });
      setLocName("");
      setLocLat("");
      setLocLon("");
      load();
    } catch (err) {
      setError(err.message);
    }
  }

  if (loading) return <div className="card">Loading admin console...</div>;

  const buildingLabels = Object.keys(analytics?.by_building || {});
  const buildingCounts = Object.values(analytics?.by_building || {});
  const categoryLabels = Object.keys(analytics?.by_category || {});
  const categoryCounts = Object.values(analytics?.by_category || {});

  return (
    <div>
      <h1 style={{ marginTop: 0 }}>Admin Console &amp; Analytics</h1>
      {error && <div className="alert alert-error">{error}</div>}

      {analytics && (
        <>
          <div className="grid-3" style={{ marginBottom: "1.25rem" }}>
            <div className="kpi-card">
              <div className="kpi-label">Total Reports</div>
              <div className="kpi-value">{analytics.totals.reports}</div>
            </div>
            <div className="kpi-card">
              <div className="kpi-label">Lost / Found</div>
              <div className="kpi-value">
                {analytics.totals.lost} / {analytics.totals.found}
              </div>
            </div>
            <div className="kpi-card">
              <div className="kpi-label">Recovery Rate</div>
              <div className="kpi-value">{analytics.totals.recovery_rate}%</div>
            </div>
          </div>

          <div className="grid-2">
            <div className="card">
              <h2 style={{ marginTop: 0 }}>Hotspots by Building</h2>
              {buildingLabels.length === 0 ? (
                <p style={{ color: "var(--text-muted)" }}>No report data yet.</p>
              ) : (
                <Bar
                  data={{
                    labels: buildingLabels,
                    datasets: [
                      {
                        label: "Reports",
                        data: buildingCounts,
                        backgroundColor: "#1d4ed8",
                      },
                    ],
                  }}
                />
              )}
            </div>
            <div className="card">
              <h2 style={{ marginTop: 0 }}>Reports by Category</h2>
              {categoryLabels.length === 0 ? (
                <p style={{ color: "var(--text-muted)" }}>No category data yet.</p>
              ) : (
                <Doughnut
                  data={{
                    labels: categoryLabels,
                    datasets: [
                      {
                        data: categoryCounts,
                        backgroundColor: [
                          "#1d4ed8",
                          "#0ea5e9",
                          "#10b981",
                          "#f59e0b",
                          "#ef4444",
                          "#8b5cf6",
                          "#64748b",
                        ],
                      },
                    ],
                  }}
                />
              )}
            </div>
          </div>
        </>
      )}

      <div className="grid-2">
        <div className="card">
          <h2 style={{ marginTop: 0 }}>Add Campus Location</h2>
          <form onSubmit={addLocation}>
            <div className="form-group">
              <label htmlFor="loc-name">Building Name</label>
              <input id="loc-name" required value={locName} onChange={(e) => setLocName(e.target.value)} placeholder="e.g. Innovation Lab" />
            </div>
            <div className="grid-2">
              <div className="form-group">
                <label htmlFor="loc-lat">Latitude</label>
                <input id="loc-lat" type="number" step="any" required value={locLat} onChange={(e) => setLocLat(e.target.value)} placeholder="12.9720" />
              </div>
              <div className="form-group">
                <label htmlFor="loc-lon">Longitude</label>
                <input id="loc-lon" type="number" step="any" required value={locLon} onChange={(e) => setLocLon(e.target.value)} placeholder="77.5950" />
              </div>
            </div>
            <button type="submit" className="btn">Add Location</button>
          </form>
        </div>

        <div className="card table-wrap">
          <h2 style={{ marginTop: 0 }}>User Management</h2>
          <table>
            <thead>
              <tr>
                <th>Name</th>
                <th>Email</th>
                <th>Role</th>
                <th>Active</th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id}>
                  <td>{u.name}</td>
                  <td>{u.email}</td>
                  <td>
                    <select
                      aria-label={`Role for ${u.email}`}
                      value={u.role}
                      onChange={(e) => updateUser(u.id, { role: e.target.value })}
                    >
                      <option value="student">student</option>
                      <option value="security">security</option>
                      <option value="admin">admin</option>
                    </select>
                  </td>
                  <td>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => updateUser(u.id, { active: !u.active })}
                    >
                      {u.active ? "Deactivate" : "Activate"}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="card table-wrap">
        <h2 style={{ marginTop: 0 }}>Recent Audit Log</h2>
        <table>
          <thead>
            <tr>
              <th>Time</th>
              <th>Actor</th>
              <th>Action</th>
              <th>Entity</th>
            </tr>
          </thead>
          <tbody>
            {auditLogs.map((log) => (
              <tr key={log.id}>
                <td>{new Date(log.timestamp).toLocaleString()}</td>
                <td>{log.actor_name}</td>
                <td><code>{log.action}</code></td>
                <td>{log.entity_type} #{log.entity_id}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
