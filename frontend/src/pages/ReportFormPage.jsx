import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "../api";

const CATEGORIES = [
  "Bottles & Flasks",
  "Electronics",
  "Bags & Wallets",
  "Keys & ID Cards",
  "Books & Notes",
  "Clothing & Accessories",
  "Other",
];

export default function ReportFormPage({ token, kind }) {
  const [locations, setLocations] = useState([]);
  const [preview, setPreview] = useState(null);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    api("/locations", token)
      .then((d) => setLocations(d.locations || []))
      .catch((err) => setError(err.message));
  }, [token]);

  function onFileChange(e) {
    const file = e.target.files?.[0];
    if (file) {
      setPreview(URL.createObjectURL(file));
    } else {
      setPreview(null);
    }
  }

  async function onSubmit(e) {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      const data = new FormData(e.currentTarget);
      data.set("kind", kind);
      const res = await api("/reports", token, { method: "POST", body: data });
      navigate(`/reports/${res.report.id}/matches`);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  const defaultTime = new Date().toISOString().slice(0, 16);

  return (
    <div className="card" style={{ maxWidth: 680, margin: "0 auto" }}>
      <h1 style={{ marginTop: 0 }}>
        Report {kind === "LOST" ? "Lost" : "Found"} Item
      </h1>
      {error && <div className="alert alert-error">{error}</div>}
      <form onSubmit={onSubmit}>
        <div className="form-group">
          <label htmlFor="rep-title">Item Title</label>
          <input id="rep-title" name="title" required placeholder="e.g. Blue Insulated Steel Flask" />
        </div>

        <div className="grid-2">
          <div className="form-group">
            <label htmlFor="rep-cat">Category</label>
            <select id="rep-cat" name="category" required>
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>
          <div className="form-group">
            <label htmlFor="rep-loc">Campus Location</label>
            <select id="rep-loc" name="location_id" required>
              {locations.map((loc) => (
                <option key={loc.id} value={loc.id}>{loc.name}</option>
              ))}
            </select>
          </div>
        </div>

        <div className="form-group">
          <label htmlFor="rep-time">Approximate Date &amp; Time</label>
          <input id="rep-time" name="occurred_at" type="datetime-local" defaultValue={defaultTime} required />
        </div>

        <div className="form-group">
          <label htmlFor="rep-desc">Description</label>
          <textarea
            id="rep-desc"
            name="description"
            rows={3}
            required
            placeholder="Color, brand, distinguishing marks, where exactly it was seen..."
          />
        </div>

        <div className="form-group">
          <label htmlFor="rep-photo">
            Photo {kind === "FOUND" ? "(Required for Found items)" : "(Optional)"}
          </label>
          <input
            id="rep-photo"
            name="photo"
            type="file"
            accept="image/*"
            required={kind === "FOUND"}
            onChange={onFileChange}
          />
          {preview && (
            <img src={preview} alt="Preview" className="item-thumb" style={{ maxWidth: 260, marginTop: "0.75rem" }} />
          )}
        </div>

        {kind === "FOUND" && (
          <div style={{ background: "var(--surface-muted)", padding: "1rem", borderRadius: 8, marginBottom: "1rem" }}>
            <h3 style={{ marginTop: 0, fontSize: "1rem" }}>Private Ownership Verification</h3>
            <div className="form-group">
              <label htmlFor="rep-q">Verification Question (shown to claimants)</label>
              <input
                id="rep-q"
                name="question"
                required
                placeholder="e.g. What sticker or engraving is on the bottom?"
              />
            </div>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label htmlFor="rep-a">Expected Answer (optional, stored hashed &amp; never shown)</label>
              <input id="rep-a" name="expected_answer" placeholder="e.g. mountain sticker" />
            </div>
          </div>
        )}

        <button className="btn" type="submit" disabled={submitting}>
          {submitting ? "Submitting & Running AI Match..." : `Submit ${kind} Report`}
        </button>
      </form>
    </div>
  );
}
