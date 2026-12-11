import { ArrowLeft, ClipboardCheck, Inbox } from "lucide-react";
import { Link } from "react-router-dom";
import { useEffect, useState } from "react";
import { api } from "../api";

export default function ClaimsPage({ token }) {
  const [submitted, setSubmitted] = useState([]);
  const [reviewQueue, setReviewQueue] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  async function load() {
    setLoading(true);
    setError("");
    try {
      const data = await api("/claims/mine", token);
      setSubmitted(data.submitted_claims || []);
      setReviewQueue(data.review_queue || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, [token]);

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

  if (loading) return <div className="card">Loading claims...</div>;

  return (
    <div className="student-page">
      <Link className="back-link" to="/dashboard"><ArrowLeft size={17} aria-hidden="true" /> Back to overview</Link>
      <header className="student-page-heading">
        <h1>Claims</h1>
        <p>Track your claims and review ownership details for items you found.</p>
      </header>
      {error && <div className="alert alert-error" role="alert">{error}</div>}

      <div className="grid-2">
        <div className="card">
          <h2 className="workflow-heading"><ClipboardCheck size={20} aria-hidden="true" /> Submitted claims</h2>
          {submitted.length === 0 ? (
            <p style={{ color: "var(--text-muted)" }}>You have not submitted any claims yet.</p>
          ) : (
            submitted.map((c) => (
              <div key={c.id} style={{ borderBottom: "1px solid var(--border)", padding: "0.75rem 0" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <strong>{c.found_title || `Claim #${c.id}`}</strong>
                  <span className={`badge badge-${c.state}`}>{c.state}</span>
                </div>
                <p style={{ margin: "0.35rem 0", fontSize: "0.88rem", color: "var(--text-muted)" }}>
                  Location: {c.found_location || "Campus"} • Match: {c.match_score}%
                </p>
                <p style={{ margin: 0, fontSize: "0.88rem" }}>Evidence: {c.private_evidence}</p>
              </div>
            ))
          )}
        </div>

        <div className="card">
          <h2 className="workflow-heading"><Inbox size={20} aria-hidden="true" /> Incoming claims</h2>
          {reviewQueue.length === 0 ? (
            <p style={{ color: "var(--text-muted)" }}>No incoming claims on your found item reports.</p>
          ) : (
            reviewQueue.map((c) => (
              <div key={c.id} style={{ borderBottom: "1px solid var(--border)", padding: "0.75rem 0" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <strong>{c.found_title}</strong>
                  <span className={`badge badge-${c.state}`}>{c.state}</span>
                </div>
                <p style={{ margin: "0.35rem 0", fontSize: "0.88rem" }}>
                  Claimant: {c.claimant_name} • Answer check:{" "}
                  {c.answer_matched === true ? "Matched" : c.answer_matched === false ? "Did not match" : "Manual review"}
                </p>
                <p style={{ margin: "0.35rem 0", fontSize: "0.88rem", color: "var(--text-muted)" }}>
                  Evidence: {c.private_evidence}
                </p>
                {c.state === "pending" && (
                  <div style={{ display: "flex", gap: "0.5rem", marginTop: "0.5rem" }}>
                    <button type="button" className="btn btn-success btn-sm" onClick={() => decide(c.id, "approve")}>
                      Approve
                    </button>
                    <button type="button" className="btn btn-danger btn-sm" onClick={() => decide(c.id, "reject")}>
                      Reject
                    </button>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
