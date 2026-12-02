import { useEffect, useState } from "react";
import { MapContainer, Marker, Popup, TileLayer } from "react-leaflet";
import L from "leaflet";
import { api } from "../api";

// Fix default Leaflet marker icon paths in Vite bundles
delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png",
  iconUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png",
  shadowUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png",
});

export default function MapPage({ token }) {
  const [pins, setPins] = useState([]);
  const [kind, setKind] = useState("");
  const [category, setCategory] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    const params = new URLSearchParams();
    if (kind) params.set("kind", kind);
    if (category) params.set("category", category);
    const qs = params.toString() ? `?${params.toString()}` : "";
    api(`/map/reports${qs}`, token)
      .then((d) => setPins(d.pins || []))
      .catch((err) => setError(err.message));
  }, [token, kind, category]);

  const center = pins.length
    ? [pins[0].location.latitude, pins[0].location.longitude]
    : [12.9716, 77.5946];

  return (
    <div>
      <div className="card" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "1rem" }}>
        <h1 style={{ margin: 0 }}>Campus Lost &amp; Found Map</h1>
        <div style={{ display: "flex", gap: "0.75rem", flexWrap: "wrap" }}>
          <select value={kind} onChange={(e) => setKind(e.target.value)} aria-label="Filter by report kind" style={{ padding: "0.45rem", borderRadius: 8, border: "1px solid var(--border)" }}>
            <option value="">All Kinds</option>
            <option value="LOST">Lost</option>
            <option value="FOUND">Found</option>
          </select>
          <select value={category} onChange={(e) => setCategory(e.target.value)} aria-label="Filter by category" style={{ padding: "0.45rem", borderRadius: 8, border: "1px solid var(--border)" }}>
            <option value="">All Categories</option>
            <option value="Bottles & Flasks">Bottles &amp; Flasks</option>
            <option value="Electronics">Electronics</option>
            <option value="Bags & Wallets">Bags &amp; Wallets</option>
            <option value="Keys & ID Cards">Keys &amp; ID Cards</option>
            <option value="Books & Notes">Books &amp; Notes</option>
            <option value="Other">Other</option>
          </select>
        </div>
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      <div className="card" style={{ padding: 0, overflow: "hidden" }}>
        <MapContainer center={center} zoom={16} style={{ height: 460, width: "100%" }}>
          <TileLayer
            attribution="&copy; OpenStreetMap contributors"
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />
          {pins.map((p) => (
            <Marker key={p.location.id} position={[p.location.latitude, p.location.longitude]}>
              <Popup>
                <strong>{p.location.name}</strong>
                <br />
                Total: {p.total} (Lost: {p.lost_count}, Found: {p.found_count})
                <ul style={{ paddingLeft: "1rem", margin: "0.4rem 0 0" }}>
                  {p.recent_items.map((item) => (
                    <li key={item.id}>
                      [{item.kind}] {item.title} ({item.status})
                    </li>
                  ))}
                </ul>
              </Popup>
            </Marker>
          ))}
        </MapContainer>
      </div>
    </div>
  );
}
