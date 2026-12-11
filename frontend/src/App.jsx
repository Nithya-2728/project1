import { lazy, Suspense, useState } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import Navbar from "./components/Navbar";
import ClaimsPage from "./pages/ClaimsPage";
import DashboardPage from "./pages/DashboardPage";
import LoginPage from "./pages/LoginPage";
import MatchesPage from "./pages/MatchesPage";
import RegisterPage from "./pages/RegisterPage";
import ReportFormPage from "./pages/ReportFormPage";

const AdminPage = lazy(() => import("./pages/AdminPage"));
const MapPage = lazy(() => import("./pages/MapPage"));
const SecurityPage = lazy(() => import("./pages/SecurityPage"));

export default function App() {
  const [token, setToken] = useState(null);
  const [user, setUser] = useState(null);
  const [unreadCount, setUnreadCount] = useState(0);

  function handleAuth(accessToken, userObj) {
    setToken(accessToken);
    setUser(userObj);
  }

  function handleLogout() {
    setToken(null);
    setUser(null);
    setUnreadCount(0);
  }

  return (
    <div>
      <Navbar user={user} unreadCount={unreadCount} onLogout={handleLogout} />
      <main className="container">
        <Suspense fallback={<p role="status">Loading page…</p>}>
          <Routes>
            <Route path="/login" element={<LoginPage onAuth={handleAuth} />} />
            <Route path="/register" element={<RegisterPage onAuth={handleAuth} />} />

            <Route
              path="/dashboard"
              element={
                token ? (
                  <DashboardPage token={token} user={user} onRefreshNotifications={setUnreadCount} />
                ) : (
                  <Navigate to="/login" replace />
                )
              }
            />
            <Route
              path="/report/lost"
              element={token ? <ReportFormPage key="lost" token={token} kind="LOST" /> : <Navigate to="/login" replace />}
            />
            <Route
              path="/report/found"
              element={token ? <ReportFormPage key="found" token={token} kind="FOUND" /> : <Navigate to="/login" replace />}
            />
            <Route
              path="/reports/:id/matches"
              element={token ? <MatchesPage token={token} /> : <Navigate to="/login" replace />}
            />
            <Route
              path="/claims"
              element={token ? <ClaimsPage token={token} /> : <Navigate to="/login" replace />}
            />
            <Route
              path="/map"
              element={token ? <MapPage token={token} /> : <Navigate to="/login" replace />}
            />
            <Route
              path="/security"
              element={
                token && (user?.role === "security" || user?.role === "admin") ? (
                  <SecurityPage token={token} />
                ) : (
                  <Navigate to="/login" replace />
                )
              }
            />
            <Route
              path="/admin"
              element={
                token && user?.role === "admin" ? (
                  <AdminPage token={token} />
                ) : (
                  <Navigate to="/login" replace />
                )
              }
            />
            <Route path="*" element={<Navigate to={token ? "/dashboard" : "/login"} replace />} />
          </Routes>
        </Suspense>
      </main>
    </div>
  );
}
