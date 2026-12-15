import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import "../components/ListingMap.css";
import { Navbar } from "../components/Navbar";
import { searchListings } from "../api/listings";
import type { Listing } from "../api/types";
import "./Engage.css";

const TYPES = [["", "All"], ["hostel", "Hostels"], ["hotel", "Hotels"], ["rental", "Rentals"], ["sale", "For sale"], ["tourism", "Tourism"]] as const;

/** Every listing that has a pinned location, on one map. */
export default function MapPage() {
  const [params, setParams] = useSearchParams();
  const type = (params.get("type") ?? "") as "" | "hostel" | "hotel" | "rental" | "sale" | "tourism";
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const layer = useRef<L.LayerGroup | null>(null);
  const [items, setItems] = useState<Listing[]>([]);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (!el.current || map.current) return;
    const m = L.map(el.current).setView([7.9465, -1.0232], 7); // Ghana
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a> contributors',
    }).addTo(m);
    layer.current = L.layerGroup().addTo(m);
    map.current = m;
    return () => { m.remove(); map.current = null; };
  }, []);

  useEffect(() => {
    let gone = false;
    setErr(null);
    searchListings(type ? { type } : {}).then((r) => { if (!gone) setItems(r); }).catch(() => { if (!gone) setErr("Couldn't load listings."); });
    return () => { gone = true; };
  }, [type]);

  useEffect(() => {
    const m = map.current; const g = layer.current;
    if (!m || !g) return;
    g.clearLayers();
    const pts: L.LatLngTuple[] = [];
    for (const l of items) {
      if (typeof l.latitude !== "number" || typeof l.longitude !== "number") continue;
      const icon = L.divIcon({ className: "lmap-pin lmap-pin--dest", html: "<span></span>", iconSize: [28, 28], iconAnchor: [14, 14] });
      // Build the popup from DOM nodes so listing text is never parsed as HTML.
      const box = document.createElement("div");
      const a = document.createElement("a");
      a.href = `/listings/${l.id}`; a.textContent = l.title; a.style.fontWeight = "600";
      const p = document.createElement("div");
      p.textContent = `${l.currency} ${parseFloat(l.price).toLocaleString()}`;
      box.append(a, p);
      L.marker([l.latitude, l.longitude], { icon, title: l.title }).bindPopup(box).addTo(g);
      pts.push([l.latitude, l.longitude]);
    }
    if (pts.length > 0) m.fitBounds(L.latLngBounds(pts).pad(0.2), { maxZoom: 15 });
  }, [items]);

  const pinned = items.filter((l) => typeof l.latitude === "number").length;

  return (
    <div className="eng-page">
      <Navbar />
      <div className="eng-wrap">
        <h1>Map</h1>
        <p className="eng-sub">{pinned} of {items.length} listings have a pinned location.</p>
        <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap", marginBottom: "0.75rem" }}>
          {TYPES.map(([v, label]) => (
            <button key={v} type="button" className={`eng-btn${type === v ? "" : " eng-btn--ghost"}`} aria-pressed={type === v} onClick={() => setParams(v ? { type: v } : {})}>{label}</button>
          ))}
        </div>
        {err && <p className="eng-err">{err}</p>}
        <div ref={el} className="map-page__map" />
      </div>
    </div>
  );
}
