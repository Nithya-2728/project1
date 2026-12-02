import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { api } from "../api";
import AuthImage from "../components/AuthImage";

export default function MatchesPage({ token }) {
  const { id } = useParams();
  const navigate = useNavigate();
  const [report, setReport] = useState(null);
  const [matches, setMatches] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [claimingMatch, setClaimingMatch] = useState(null);
  const [answer, setAnswer] = useState("");
  const [evidence, setEvidence] = useState("");
  const [successMsg, setSuccessMsg] = useState("");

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
    try {
      const data = await api(`/reports/${id}/rematch`, token, { method: "POST" });
      setReport(data.report);
      setMatches(data.matches || []);
    } catch (err) {
      setError(err.message);
    }
  }

  async function submitClaim(e) {
    e.preventDefault();
    setError("");
    try {
      await api(`/matches/${claimingMatch.id}/claims`, token, {
        method: "POST",
        body: JSON.stringify({ answer, private_evidence: evidence }),
      });
      setClaimingMatch(null);
      setAnswer("");
      setEvidence("");
      setSuccessMsg("Claim submitted! Track its status in the Claims tab.");
    } catch (err) {
      setError(err.message);
    }
  }

  if (loading) return <div className="card">Loading AI match candidates...</div>;

  return (
    <div>
      {error && <div className="alert alert-error">{error}</div>}
      {successMsg && (
        <div className="alert alert-success">
          {successMsg}{" "}
          <button type="button" className="btn btn-sm" onClick={() => navigate("/claims")} style={{ marginLeft: "0.75rem" }}>
            Go to Claims
          </button>
        </div>
      )}

      {report && (
        <div className="card">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "1rem" }}>
            <div>
              <h1 style={{ margin: 0 }}>Matches for [{report.kind}] {report.title}</h1>
              <p style={{ margin: "0.25rem 0 0", color: "var(--text-muted)" }}>
                {report.category} • {report.location_name} • Status: <span className={`badge badge-${report.status}`}>{report.status}</span>
              </p>
            </div>
            <button type="button" className="btn btn-secondary" onClick={rematch}>
              Recompute AI Matches
            </button>
          </div>
        </div>
      )}

      {claimingMatch && (
        <div className="card" style={{ borderColor: "var(--primary)" }}>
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
              <button type="submit" className="btn">Submit Claim</button>
              <button type="button" className="btn btn-secondary" onClick={() => setClaimingMatch(null)}>
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}

      {matches.length === 0 ? (
        <div className="card">
          <p style={{ margin: 0, color: "var(--text-muted)" }}>
            No candidate matches above threshold yet. Click "Recompute AI Matches" after new reports are posted.
          </p>
        </div>
      ) : (
        <div className="grid-2">
          {matches.map((m) => (
            <div key={m.id} className="card">
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <h3 style={{ margin: 0 }}>{m.candidate?.title}</h3>
                <strong>{m.score}% Match</strong>
              </div>
              <div className="score-bar" aria-label={`Match score ${m.score}%`}>
                <div style={{ width: `${Math.min(100, m.score)}%` }} />
              </div>
              <p style={{ fontSize: "0.85rem", color: "var(--text-muted)", margin: "0.35rem 0 0.75rem" }}>
                Semantic: {Math.round((m.components?.semantic || 0) * 100)}%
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
                <button type="button" className="btn" onClick={() => setClaimingMatch(m)}>
                  Claim This Item
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
