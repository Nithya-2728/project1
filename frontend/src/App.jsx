import { useState } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import Navbar from "./components/Navbar";
import AdminPage from "./pages/AdminPage";
import ClaimsPage from "./pages/ClaimsPage";
import DashboardPage from "./pages/DashboardPage";
import LoginPage from "./pages/LoginPage";
import MapPage from "./pages/MapPage";
import MatchesPage from "./pages/MatchesPage";
import RegisterPage from "./pages/RegisterPage";
import ReportFormPage from "./pages/ReportFormPage";
import SecurityPage from "./pages/SecurityPage";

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
        <Routes>
          <Route path="/login" element={<LoginPage onAuth={handleAuth} />} />
          <Route path="/register" element={<RegisterPage onAuth={handleAuth} />} />

          <Route
            path="/dashboard"
            element={
              token ? (
                <DashboardPage token={token} onRefreshNotifications={setUnreadCount} />
              ) : (
                <Navigate to="/login" replace />
              )
            }
          />
          <Route
            path="/report/lost"
            element={token ? <ReportFormPage token={token} kind="LOST" /> : <Navigate to="/login" replace />}
          />
          <Route
            path="/report/found"
            element={token ? <ReportFormPage token={token} kind="FOUND" /> : <Navigate to="/login" replace />}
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
      </main>
    </div>
  );
}
