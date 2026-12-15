import { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import "./ListingMap.css";

// Centre of Ghana, used before an owner has picked anything.
const DEFAULT_CENTER: [number, number] = [7.9465, -1.0232];

interface Props {
  value: { lat: number; lng: number } | null;
  onChange: (value: { lat: number; lng: number } | null) => void;
}

/** Lets an owner drop a pin on their property. Stores plain latitude/longitude. */
export function LocationPicker({ value, onChange }: Props) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const marker = useRef<L.Marker | null>(null);
  const cb = useRef(onChange);
  cb.current = onChange;

  function place(lat: number, lng: number) {
    const m = map.current;
    if (!m) return;
    if (!marker.current) {
      marker.current = L.marker([lat, lng], {
        draggable: true,
        icon: L.divIcon({ className: "lmap-pin lmap-pin--dest", html: "<span></span>", iconSize: [28, 28], iconAnchor: [14, 14] }),
      }).addTo(m);
      marker.current.on("dragend", () => {
        const p = marker.current!.getLatLng();
        cb.current({ lat: p.lat, lng: p.lng });
      });
    } else {
      marker.current.setLatLng([lat, lng]);
    }
  }

  useEffect(() => {
    if (!el.current || map.current) return;
    const m = L.map(el.current, { scrollWheelZoom: false }).setView(value ? [value.lat, value.lng] : DEFAULT_CENTER, value ? 16 : 6);
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a> contributors',
    }).addTo(m);
    map.current = m;
    if (value) place(value.lat, value.lng);
    m.on("click", (e: L.LeafletMouseEvent) => {
      place(e.latlng.lat, e.latlng.lng);
      cb.current({ lat: e.latlng.lat, lng: e.latlng.lng });
    });
    return () => {
      m.remove();
      map.current = null;
      marker.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function useHere() {
    navigator.geolocation?.getCurrentPosition(
      (pos) => {
        const { latitude, longitude } = pos.coords;
        place(latitude, longitude);
        map.current?.setView([latitude, longitude], 17);
        cb.current({ lat: latitude, lng: longitude });
      },
      () => undefined,
      { enableHighAccuracy: true, timeout: 12000 }
    );
  }

  function clear() {
    marker.current?.remove();
    marker.current = null;
    cb.current(null);
  }

  return (
    <div className="lmap-picker">
      <div className="lmap__controls">
        <button type="button" className="lmap__btn" onClick={useHere}>Use my current location</button>
        {value && <button type="button" className="lmap__btn" onClick={clear}>Remove pin</button>}
      </div>
      <div className="lmap__canvas-wrap">
        <div ref={el} className="lmap__canvas lmap__canvas--pick" role="application" aria-label="Tap the map to place a pin on your property" />
      </div>
      <p className="lmap__note" style={{ marginTop: "0.5rem" }}>
        {value ? `Pinned at ${value.lat.toFixed(5)}, ${value.lng.toFixed(5)}. Drag the pin to adjust.` : "Tap the map where your property is. Guests will get directions to this exact spot."}
      </p>
    </div>
  );
}
