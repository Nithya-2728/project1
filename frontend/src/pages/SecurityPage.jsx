import { useEffect, useState } from "react";
import { api } from "../api";

export default function SecurityPage({ token }) {
  const [claims, setClaims] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  async function load() {
    setLoading(true);
    setError("");
    try {
      const data = await api("/security/claims", token);
      setClaims(data.claims || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, [token]);

  async function confirmReturn(claimId) {
    setError("");
    setMessage("");
    try {
      await api(`/claims/${claimId}/return`, token, { method: "POST" });
      setMessage(`Claim #${claimId} marked as returned and both reports closed.`);
      load();
    } catch (err) {
      setError(err.message);
    }
  }

  async function decide(claimId, decision) {
    setError("");
    try {
      await api(`/claims/${claimId}/decision`, token, {
        method: "POST",
        body: JSON.stringify({ decision }),
      });
      load();
    } catch (err) {
      setError(err.message);
    }
  }

  if (loading) return <div className="card">Loading security desk queue...</div>;

  return (
    <div>
      <h1 style={{ marginTop: 0 }}>Security Desk — Custody &amp; Handover</h1>
      {error && <div className="alert alert-error">{error}</div>}
      {message && <div className="alert alert-success">{message}</div>}

      <div className="card table-wrap">
        {claims.length === 0 ? (
          <p style={{ color: "var(--text-muted)" }}>No claims in the security queue.</p>
        ) : (
          <table>
            <thead>
              <tr>
                <th>ID</th>
                <th>Item</th>
                <th>Location</th>
                <th>Claimant</th>
                <th>Evidence</th>
                <th>State</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {claims.map((c) => (
                <tr key={c.id}>
                  <td>#{c.id}</td>
                  <td>{c.found_title}</td>
                  <td>{c.found_location || "—"}</td>
                  <td>{c.claimant_name}</td>
                  <td>{c.private_evidence}</td>
                  <td><span className={`badge badge-${c.state}`}>{c.state}</span></td>
                  <td>
                    {c.state === "pending" && (
                      <div style={{ display: "flex", gap: "0.4rem" }}>
                        <button type="button" className="btn btn-success btn-sm" onClick={() => decide(c.id, "approve")}>
                          Approve
                        </button>
                        <button type="button" className="btn btn-danger btn-sm" onClick={() => decide(c.id, "reject")}>
                          Reject
                        </button>
                      </div>
                    )}
                    {c.state === "approved" && (
                      <button type="button" className="btn btn-sm" onClick={() => confirmReturn(c.id)}>
                        Confirm Handover
                      </button>
                    )}
                    {c.state === "returned" && <span style={{ color: "var(--success)" }}>Completed</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
