import {
  ArrowRight, ArrowUpRight, Bell, Check, CircleCheck, ClipboardList, Clock,
  MapPin, Package, Plus, ScanLine, Search,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { api } from "../api";
import AuthImage from "../components/AuthImage";

const filters = [
  { key: "all", label: "All reports" },
  { key: "LOST", label: "Lost" },
  { key: "FOUND", label: "Found" },
  { key: "returned", label: "Returned" },
];

export default function DashboardPage({ token, user, onRefreshNotifications }) {
  const [data, setData] = useState({ reports: [], notifications: [] });
  const [filter, setFilter] = useState("all");
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [markedRead, setMarkedRead] = useState(null);
  const [confirmCancel, setConfirmCancel] = useState(null);
  const [cancelling, setCancelling] = useState(false);
  const { hash } = useLocation();
  const { reports, notifications } = data;

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [reportData, notificationData] = await Promise.all([
        api("/reports/mine", token),
        api("/notifications", token),
      ]);
      setData({ reports: reportData.reports || [], notifications: notificationData.notifications || [] });
      onRefreshNotifications(notificationData.unread_count || 0);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [token, onRefreshNotifications]);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    if (hash === "#activity") document.getElementById("activity")?.focus();
  }, [hash]);

  async function markRead(id) {
    setMarkedRead(id);
    setError("");
    try {
      await api(`/notifications/${id}/read`, token, { method: "PATCH" });
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setMarkedRead(null);
    }
  }

  async function cancelReport(id) {
    setCancelling(true);
    setError("");
    try {
      await api(`/reports/${id}/cancel`, token, { method: "POST" });
      setConfirmCancel(null);
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setCancelling(false);
    }
  }

  const searchTerm = query.trim().toLowerCase();
  const visibleReports = reports.filter((report) => (
    (filter === "all" || report.kind === filter || report.status === filter)
    && [report.title, report.category, report.location_name].some((value) => value?.toLowerCase().includes(searchTerm))
  ));
  const unread = notifications.filter((notification) => !notification.read_at).length;
  const stats = [
    { label: "Total reports", count: reports.length, icon: ClipboardList, tone: "green" },
    { label: "In progress", count: reports.filter((report) => ["open", "matched", "claimed"].includes(report.status)).length, icon: Clock, tone: "amber" },
    { label: "Returned", count: reports.filter((report) => report.status === "returned").length, icon: CircleCheck, tone: "blue" },
  ];
  const firstName = user?.name?.trim().split(/\s+/)[0];

  return (
    <div className="student-dashboard">
      <section className="dashboard-hero" aria-labelledby="dashboard-title">
        <div className="hero-copy">
          <h1 id="dashboard-title">{firstName ? `Welcome, ${firstName}.` : "Welcome to CampusFind."}</h1>
          <p>Lost something on campus? Report it here and we’ll look for possible matches.</p>
          <div className="button-row">
            <Link to="/report/lost" className="btn"><Search size={17} aria-hidden="true" /> Report lost item</Link>
            <Link to="/report/found" className="btn btn-secondary"><Plus size={18} aria-hidden="true" /> Report found item</Link>
          </div>
        </div>
        <div className="hero-photo" aria-hidden="true" />
      </section>

      <div className="dashboard-stats" aria-label="Report summary">
        {stats.map(({ label, count, icon: Icon, tone }) => (
          <div className="dashboard-stat" key={label}>
            <span className={`icon-tile icon-${tone}`}><Icon size={21} aria-hidden="true" /></span>
            <div><span>{label}</span><strong>{loading ? "—" : count}</strong></div>
          </div>
        ))}
      </div>

      {error && <div className="alert alert-error" role="alert">{error} <button type="button" className="text-button" onClick={load}>Try again</button></div>}

      <div className="dashboard-columns">
        <section className="card dashboard-panel" aria-labelledby="reports-title">
          <div className="panel-heading">
            <h2 id="reports-title">My reports</h2>
            <label className="report-search">
              <Search size={16} aria-hidden="true" />
              <input type="search" aria-label="Search my reports" placeholder="Search reports" value={query} onChange={(event) => setQuery(event.target.value)} />
            </label>
          </div>
          <div className="report-filters" role="group" aria-label="Filter my reports">
            {filters.map(({ key, label }) => (
              <button type="button" key={key} aria-pressed={key === filter} onClick={() => setFilter(key)}>{label}</button>
            ))}
          </div>
          {loading ? <p className="panel-state" role="status">Loading your reports…</p> : (
            visibleReports.length ? (
              <ul className="report-list">
                {visibleReports.map((report) => (
                  <li key={report.id} className="report-row">
                    <div className="report-thumb">
                      {report.has_photo
                        ? <AuthImage src={report.photo_url} alt="" token={token} />
                        : <Package size={22} aria-hidden="true" />}
                    </div>
                    <div className="report-detail">
                      <div className="report-meta">
                        <span className={`report-kind kind-${report.kind.toLowerCase()}`}>{report.kind === "FOUND" ? "Found" : "Lost"}</span>
                        <span className={`badge badge-${report.status}`}>{report.status}</span>
                      </div>
                      <h3>{report.title}</h3>
                      <p>{[report.category, report.location_name].filter(Boolean).join(" · ")}</p>
                      <div className="button-row">
                        <Link className="report-link" to={`/reports/${report.id}/matches`}>View matches <ArrowRight size={15} aria-hidden="true" /></Link>
                        {["open", "matched"].includes(report.status) && (
                          confirmCancel === report.id
                            ? <>
                                <button type="button" className="text-button danger-text" disabled={cancelling} onClick={() => cancelReport(report.id)}>{cancelling ? "Cancelling…" : "Confirm cancellation"}</button>
                                <button type="button" className="text-button" disabled={cancelling} onClick={() => setConfirmCancel(null)}>Keep report</button>
                              </>
                            : <button type="button" className="text-button" onClick={() => setConfirmCancel(report.id)}>Cancel report</button>
                        )}
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="panel-state">
                <span className="icon-tile icon-green"><Package size={24} aria-hidden="true" /></span>
                <h3>{reports.length ? "No reports fit this view" : "Your reports will appear here"}</h3>
                {reports.length
                  ? <button type="button" className="text-button" onClick={() => { setFilter("all"); setQuery(""); }}>Clear filters</button>
                  : <p>Use the buttons above to report a lost or found item.</p>}
              </div>
            )
          )}
        </section>

        <aside className="dashboard-aside">
          <section id="activity" tabIndex={-1} className="card dashboard-panel" aria-labelledby="activity-title">
            <div className="panel-heading">
              <h2 id="activity-title">Activity</h2>
              {unread > 0 && <span className="badge badge-ready">{unread} new</span>}
            </div>
            {loading ? <p className="activity-empty">Loading updates…</p> : notifications.length ? (
              <ul className="activity-list">
                {notifications.map((notification) => (
                  <li key={notification.id} className={notification.read_at ? "" : "activity-unread"}>
                    <Bell size={17} aria-hidden="true" />
                    <div>
                      <p>{notification.message}</p>
                      {!notification.read_at && (
                        <button className="text-button" type="button" disabled={markedRead !== null} onClick={() => markRead(notification.id)}>
                          <Check size={14} aria-hidden="true" /> {markedRead === notification.id ? "Saving…" : "Mark as read"}
                        </button>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            ) : <p className="activity-empty"><Bell size={18} aria-hidden="true" /> We’ll post updates here when we find a possible match.</p>}
          </section>

          <section className="card dashboard-panel shortcuts" aria-labelledby="shortcuts-title">
            <div className="panel-heading"><h2 id="shortcuts-title">Explore</h2></div>
            <Link to="/map">
              <span className="icon-tile icon-blue"><MapPin size={19} aria-hidden="true" /></span>
              <span><strong>Campus map</strong><small>See where items were reported</small></span>
              <ArrowUpRight size={17} aria-hidden="true" />
            </Link>
            <Link to="/claims">
              <span className="icon-tile icon-amber"><ScanLine size={19} aria-hidden="true" /></span>
              <span><strong>My claims</strong><small>Track ownership and returns</small></span>
              <ArrowUpRight size={17} aria-hidden="true" />
            </Link>
          </section>
        </aside>
      </div>
    </div>
  );
}
