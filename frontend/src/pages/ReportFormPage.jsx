import { ArrowLeft, ArrowRight, Camera, MapPin, ShieldCheck } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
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
  const [locations, setLocations] = useState(null);
  const [photo, setPhoto] = useState(null);
  const [preview, setPreview] = useState(null);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const navigate = useNavigate();
  const found = kind === "FOUND";

  useEffect(() => {
    let active = true;
    api("/locations", token)
      .then((data) => { if (active) setLocations(data.locations || []); })
      .catch((err) => { if (active) setError(err.message); });
    return () => { active = false; };
  }, [token]);

  useEffect(() => {
    if (!photo) {
      setPreview(null);
      return;
    }
    const url = URL.createObjectURL(photo);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [photo]);

  function onFileChange(event) {
    const file = event.target.files?.[0];
    setError("");
    if (file && file.size >= 5 * 1024 * 1024) {
      event.target.value = "";
      setPhoto(null);
      setError("Choose an image smaller than 5 MB.");
      return;
    }
    setPhoto(file || null);
  }

  async function onSubmit(event) {
    event.preventDefault();
    if (submitting || !locations?.length) return;
    setError("");
    setSubmitting(true);
    try {
      const data = new FormData(event.currentTarget);
      data.set("kind", kind);
      data.set("occurred_at", new Date(data.get("occurred_at")).toISOString());
      const result = await api("/reports", token, { method: "POST", body: data });
      navigate(`/reports/${result.report.id}/matches`);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  const now = new Date();
  const defaultTime = new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);

  return (
    <div className="student-page">
      <Link className="back-link" to="/dashboard"><ArrowLeft size={17} aria-hidden="true" /> Back to overview</Link>
      <header className="student-page-heading">
        <h1>Report a {found ? "found" : "lost"} item</h1>
        <p>{found ? "Help the owner recognize their item with a clear photo and a few details." : "Share what’s missing and where you last saw it so we can look for matches."}</p>
      </header>
      <div className="report-layout">
        <form className="card report-form" onSubmit={onSubmit} aria-busy={submitting}>
          {error && <div className="alert alert-error" role="alert">{error}</div>}
          <h2>Item details</h2>
          <div className="form-group">
            <label htmlFor="rep-title">Item name</label>
            <input id="rep-title" name="title" maxLength={160} required placeholder="e.g. Blue insulated water bottle" />
          </div>
          <div className="report-fields">
            <div className="form-group">
              <label htmlFor="rep-cat">Category</label>
              <select id="rep-cat" name="category" required defaultValue="">
                <option value="" disabled>Choose a category</option>
                {CATEGORIES.map((category) => <option key={category}>{category}</option>)}
              </select>
            </div>
            <div className="form-group">
              <label htmlFor="rep-loc">Campus location</label>
              <select id="rep-loc" name="location_id" required defaultValue="" disabled={!locations?.length}>
                <option value="" disabled>{locations ? "Choose a location" : "Loading locations…"}</option>
                {locations?.map((location) => <option key={location.id} value={location.id}>{location.name}</option>)}
              </select>
            </div>
          </div>
          {locations?.length === 0 && (
            <p className="report-note" role="status">No campus locations are available. Ask a CampusFind administrator to add one before submitting.</p>
          )}
          <div className="form-group">
            <label htmlFor="rep-time">Approximate date and time</label>
            <input id="rep-time" name="occurred_at" type="datetime-local" defaultValue={defaultTime} required />
          </div>
          <div className="form-group">
            <label htmlFor="rep-desc">Description</label>
            <textarea id="rep-desc" name="description" rows={4} minLength={5} required
              placeholder="Include the color, brand, or a detail that makes the item easy to recognize." />
          </div>

          <div className="form-group upload-field">
            <label htmlFor="rep-photo"><Camera size={20} aria-hidden="true" /> {found ? "Add an item photo" : "Add a photo (optional)"}</label>
            <input id="rep-photo" name="photo" type="file" accept="image/*" required={found}
              onChange={onFileChange} aria-describedby="report-photo-help" />
            <small id="report-photo-help">Choose an image smaller than 5 MB.</small>
            {preview && <img src={preview} alt="Selected item preview" className="item-thumb" />}
          </div>

          {found && (
            <fieldset className="verification-fields">
              <legend>Ownership check</legend>
              <div className="form-group">
                <label htmlFor="rep-q">Question for the owner</label>
                <input id="rep-q" name="question" required placeholder="e.g. What sticker is on the bottom?" />
              </div>
              <div className="form-group">
                <label htmlFor="rep-a">Expected answer (optional)</label>
                <input id="rep-a" name="expected_answer" placeholder="e.g. A mountain sticker" />
              </div>
            </fieldset>
          )}

          <button className="btn report-submit" type="submit" disabled={submitting || !locations?.length}>
            {submitting ? "Submitting report…" : "Submit report"} <ArrowRight size={17} aria-hidden="true" />
          </button>
        </form>
        <aside className="report-tips">
          <div className="card tip-card">
            <span className="icon-tile icon-green"><MapPin size={21} aria-hidden="true" /></span>
            <h2>Pinpoint the location</h2>
            <p>Add a room number, floor, or nearby landmark in the description to help people narrow down the search.</p>
          </div>
          {found && (
            <div className="card tip-card">
              <span className="icon-tile icon-amber"><ShieldCheck size={21} aria-hidden="true" /></span>
              <h2>Save one detail for the owner</h2>
              <p>Use a detail the owner would know for your ownership question. Keep the answer out of the description and photo.</p>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
