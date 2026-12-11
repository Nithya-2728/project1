import { ArrowLeft, MapPin } from "lucide-react";
import { useEffect, useState } from "react";
import { MapContainer, Marker, Popup, TileLayer, useMap } from "react-leaflet";
import { Link } from "react-router-dom";
import { icon } from "leaflet";
import markerImage from "leaflet/dist/images/marker-icon.png";
import markerRetinaImage from "leaflet/dist/images/marker-icon-2x.png";
import markerShadow from "leaflet/dist/images/marker-shadow.png";
import { api } from "../api";

const marker = icon({
  iconUrl: markerImage,
  iconRetinaUrl: markerRetinaImage,
  shadowUrl: markerShadow,
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  popupAnchor: [1, -34],
  shadowSize: [41, 41],
});

const coordinates = ({ location }) => [location.latitude, location.longitude];

function MapViewport({ pins, selected }) {
  const map = useMap();
  useEffect(() => {
    if (selected) {
      map.setView(coordinates(selected), 17, { animate: false });
    } else if (pins.length) {
      map.fitBounds(pins.map(coordinates), { padding: [35, 35], maxZoom: 16, animate: false });
    }
  }, [map, pins, selected]);
  return null;
}

export default function MapPage({ token }) {
  const [pins, setPins] = useState([]);
  const [kind, setKind] = useState("");
  const [category, setCategory] = useState("");
  const [selectedId, setSelectedId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams();
    if (kind) params.set("kind", kind);
    if (category) params.set("category", category);
    const query = params.size ? `?${params}` : "";
    setError("");
    setLoading(true);
    api(`/map/reports${query}`, token, { signal: controller.signal })
      .then((data) => {
        if (!controller.signal.aborted) setPins(data.pins || []);
      })
      .catch((err) => {
        if (!controller.signal.aborted) {
          setPins([]);
          setError(err.message);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [token, kind, category]);

  const selected = pins.find((pin) => pin.location.id === selectedId);

  return (
    <div className="student-page">
      <Link className="back-link" to="/dashboard"><ArrowLeft size={17} aria-hidden="true" /> Back to overview</Link>
      <header className="student-page-heading results-heading">
        <div>
          <h1>Campus map</h1>
          <p>Explore where lost and found items were reported.</p>
        </div>
        <div className="map-filters">
          <select value={kind} onChange={(event) => { setSelectedId(null); setKind(event.target.value); }} aria-label="Filter by report kind">
            <option value="">Lost and found</option>
            <option value="LOST">Lost items</option>
            <option value="FOUND">Found items</option>
          </select>
          <select value={category} onChange={(event) => { setSelectedId(null); setCategory(event.target.value); }} aria-label="Filter by category">
            <option value="">All categories</option>
            <option>Bottles &amp; Flasks</option>
            <option>Electronics</option>
            <option>Bags &amp; Wallets</option>
            <option>Keys &amp; ID Cards</option>
            <option>Books &amp; Notes</option>
            <option>Clothing &amp; Accessories</option>
            <option>Other</option>
          </select>
        </div>
      </header>

      {error && <div className="alert alert-error" role="alert">{error}</div>}

      <div className="map-layout">
        <div className="card map-card">
          <MapContainer center={[20.59, 78.96]} zoom={5} className="campus-map" scrollWheelZoom={false} zoomAnimation={false}>
            <TileLayer
              attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
              url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            />
            <MapViewport pins={pins} selected={selected} />
            {pins.map((pin) => (
              <Marker key={pin.location.id} position={coordinates(pin)} icon={marker} title={pin.location.name}>
                <Popup>
                  <strong>{pin.location.name}</strong>
                  <ul>
                    {pin.recent_items.map((item) => (
                      <li key={item.id}>{item.kind === "LOST" ? "Lost" : "Found"} · {item.title}</li>
                    ))}
                  </ul>
                </Popup>
              </Marker>
            ))}
          </MapContainer>
        </div>
        <aside className="card dashboard-panel">
          <div className="panel-heading"><h2>Reported locations</h2></div>
          {loading ? <p className="activity-empty" role="status">Loading locations…</p> : (
            pins.length ? (
              <ul className="map-locations">
                {pins.map((pin) => (
                  <li key={pin.location.id}>
                    <button type="button" aria-pressed={selectedId === pin.location.id}
                      onClick={() => setSelectedId(selectedId === pin.location.id ? null : pin.location.id)}>
                      <MapPin size={19} aria-hidden="true" />
                      <span><strong>{pin.location.name}</strong><small>{pin.lost_count} lost · {pin.found_count} found</small></span>
                    </button>
                    {selectedId === pin.location.id && (
                      <ul className="map-reports">
                        {pin.recent_items.map((item) => (
                          <li key={item.id}><strong>{item.kind === "LOST" ? "Lost" : "Found"}</strong> · {item.title}</li>
                        ))}
                      </ul>
                    )}
                  </li>
                ))}
              </ul>
            ) : <p className="activity-empty">No reports match these filters.</p>
          )}
        </aside>
      </div>
    </div>
  );
}
