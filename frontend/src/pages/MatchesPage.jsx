import { ArrowLeft, RefreshCw, ScanLine } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { api } from "../api";
import AuthImage from "../components/AuthImage";

export default function MatchesPage({ token }) {
  const { id } = useParams();
  const [report, setReport] = useState(null);
  const [matches, setMatches] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [claimingMatch, setClaimingMatch] = useState(null);
  const [answer, setAnswer] = useState("");
  const [evidence, setEvidence] = useState("");
  const [claimed, setClaimed] = useState([]);
  const [rematching, setRematching] = useState(false);
  const [submittingClaim, setSubmittingClaim] = useState(false);

  async function load() {
    setLoading(true);
    setError("");
    try {
      const data = await api(`/reports/${id}/matches`, token);
      setReport(data.report);
      setMatches(data.matches || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, [id, token]);

  async function rematch() {
    setError("");
    setRematching(true);
    try {
      const data = await api(`/reports/${id}/rematch`, token, { method: "POST" });
      setReport(data.report);
      setMatches(data.matches || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setRematching(false);
    }
  }

  async function submitClaim(e) {
    e.preventDefault();
    setError("");
    setSubmittingClaim(true);
    try {
      await api(`/matches/${claimingMatch.id}/claims`, token, {
        method: "POST",
        body: JSON.stringify({ answer, private_evidence: evidence }),
      });
      setClaimingMatch(null);
      setAnswer("");
      setEvidence("");
      setClaimed((previous) => [...previous, claimingMatch.id]);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmittingClaim(false);
    }
  }

  if (loading) return <div className="card">Loading AI match candidates...</div>;

  return (
    <div className="student-page">
      <Link className="back-link" to="/dashboard"><ArrowLeft size={17} aria-hidden="true" /> Back to overview</Link>
      <header className="student-page-heading results-heading">
        <div>
          <h1>Possible matches</h1>
          {report && <p>{report.title} · {report.location_name} <span className={`badge badge-${report.status}`}>{report.status}</span></p>}
        </div>
        {report && (
          <button type="button" className="btn btn-secondary" onClick={rematch} disabled={rematching}>
            <RefreshCw size={16} aria-hidden="true" /> {rematching ? "Checking for matches…" : "Check for new matches"}
          </button>
        )}
      </header>
      {error && <div className="alert alert-error" role="alert">{error}</div>}
      {claimed.length > 0 && (
        <div className="alert alert-success" role="status">
          Claim submitted. <Link to="/claims">Track your claims</Link>
        </div>
      )}

      {claimingMatch && (
        <div className="card claim-form" aria-busy={submittingClaim}>
          <h2 style={{ marginTop: 0 }}>Claim: {claimingMatch.candidate?.title}</h2>
          <p>
            <strong>Verification Question:</strong>{" "}
            {claimingMatch.candidate?.verification_question || "Describe a unique identifying detail."}
          </p>
          <form onSubmit={submitClaim}>
            <div className="form-group">
              <label htmlFor="claim-answer">Verification Answer</label>
              <input
                id="claim-answer"
                value={answer}
                onChange={(e) => setAnswer(e.target.value)}
                placeholder="Answer to the finder's question"
              />
            </div>
            <div className="form-group">
              <label htmlFor="claim-evidence">Additional Private Ownership Evidence</label>
              <textarea
                id="claim-evidence"
                rows={3}
                required
                value={evidence}
                onChange={(e) => setEvidence(e.target.value)}
                placeholder="Serial number, scratches, contents, or purchase details..."
              />
            </div>
            <div style={{ display: "flex", gap: "0.5rem" }}>
              <button type="submit" className="btn" disabled={submittingClaim}>{submittingClaim ? "Submitting…" : "Submit claim"}</button>
              <button type="button" className="btn btn-secondary" disabled={submittingClaim} onClick={() => setClaimingMatch(null)}>
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}

      {matches.length === 0 ? (
        report && (
          <div className="card panel-state">
            <span className="icon-tile icon-green"><ScanLine size={22} aria-hidden="true" /></span>
            <h3>No matches yet</h3>
            <p>Check back as students add more reports.</p>
          </div>
        )
      ) : (
        <div className="grid-2">
          {matches.map((m) => (
            <div key={m.id} className="card match-card">
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <h3 style={{ margin: 0 }}>{m.candidate?.title}</h3>
                <strong>{m.score}% Match</strong>
              </div>
              <div className="score-bar" aria-label={`Match score ${m.score}%`}>
                <div style={{ width: `${Math.min(100, m.score)}%` }} />
              </div>
              <p style={{ fontSize: "0.85rem", color: "var(--text-muted)", margin: "0.35rem 0 0.75rem" }}>
                Item details: {Math.round((m.components?.semantic || 0) * 100)}%
                {m.components?.location != null && ` • Location: ${Math.round(m.components.location * 100)}%`}
                {m.components?.time != null && ` • Time: ${Math.round(m.components.time * 100)}%`}
              </p>
              <p style={{ margin: "0 0 0.75rem" }}>{m.candidate?.description}</p>
              <p style={{ fontSize: "0.88rem", color: "var(--text-muted)" }}>
                {m.candidate?.location_name} • {m.candidate?.category}
              </p>
              {m.candidate?.has_photo && (
                <div style={{ margin: "0.75rem 0" }}>
                  <AuthImage src={m.candidate.photo_url} alt={m.candidate.title} token={token} />
                </div>
              )}
              {report?.kind === "LOST" && m.candidate?.status !== "returned" && (
                <button type="button" className="btn" disabled={claimed.includes(m.id)} onClick={() => {
                  setAnswer("");
                  setEvidence("");
                  setClaimingMatch(m);
                  requestAnimationFrame(() => document.getElementById("claim-answer")?.focus());
                }}>
                  {claimed.includes(m.id) ? "Claim submitted" : "Claim this item"}
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
