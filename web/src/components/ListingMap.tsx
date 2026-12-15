import { useEffect, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import {
  fetchRoute,
  formatDistance,
  formatDuration,
  straightLineKm,
  suggestMode,
  type LatLng,
  type RouteResult,
  type TravelMode,
} from "../utils/directions";
import "./ListingMap.css";

const TILES = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
const MODE_LABEL: Record<TravelMode, string> = { driving: "Car or taxi", walking: "Walk", cycling: "Bike" };

function pin(kind: "dest" | "me"): L.DivIcon {
  return L.divIcon({
    className: `lmap-pin lmap-pin--${kind}`,
    html: `<span></span>`,
    iconSize: [28, 28],
    iconAnchor: [14, 14],
  });
}

interface Props {
  destination: LatLng | null;
  title: string;
  address?: string;
}

/** Shows where a listing is, and works out how to get there. No API key needed. */
export function ListingMap({ destination, title, address }: Props) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const routeLayer = useRef<L.Polyline | null>(null);
  const meMarker = useRef<L.Marker | null>(null);
  const aborter = useRef<AbortController | null>(null);

  const [origin, setOrigin] = useState<LatLng | null>(null);
  const [mode, setMode] = useState<TravelMode>("driving");
  const [route, setRoute] = useState<RouteResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pickStart, setPickStart] = useState(false);
  const pickRef = useRef(false);
  pickRef.current = pickStart;

  // Create the map once.
  useEffect(() => {
    if (!destination || !el.current || map.current) return;
    const m = L.map(el.current, { scrollWheelZoom: false }).setView([destination.lat, destination.lng], 15);
    L.tileLayer(TILES, {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a> contributors',
    }).addTo(m);
    L.marker([destination.lat, destination.lng], { icon: pin("dest"), title }).addTo(m);
    m.on("click", (e: L.LeafletMouseEvent) => {
      if (pickRef.current) {
        setOrigin({ lat: e.latlng.lat, lng: e.latlng.lng });
        setPickStart(false);
      }
    });
    map.current = m;
    return () => {
      m.remove();
      map.current = null;
    };
  }, [destination, title]);

  // Draw my start point.
  useEffect(() => {
    const m = map.current;
    if (!m) return;
    meMarker.current?.remove();
    meMarker.current = null;
    if (origin) meMarker.current = L.marker([origin.lat, origin.lng], { icon: pin("me") }).addTo(m);
  }, [origin]);

  // Work out the route whenever the start or the way of travelling changes.
  useEffect(() => {
    if (!origin || !destination) return;
    aborter.current?.abort();
    const ctl = new AbortController();
    aborter.current = ctl;
    setBusy(true);
    setError(null);
    fetchRoute(origin, destination, mode, ctl.signal)
      .then((r) => {
        setRoute(r);
        const m = map.current;
        if (!m) return;
        routeLayer.current?.remove();
        routeLayer.current = L.polyline(r.path, { color: "#2563eb", weight: 6, opacity: 0.9 }).addTo(m);
        m.fitBounds(routeLayer.current.getBounds(), { padding: [40, 40] });
      })
      .catch((e: Error) => {
        if (e.name === "AbortError") return;
        setRoute(null);
        setError(e.message);
      })
      .finally(() => {
        if (!ctl.signal.aborted) setBusy(false);
      });
    return () => ctl.abort();
  }, [origin, destination, mode]);

  function useMyLocation() {
    setError(null);
    if (!navigator.geolocation) {
      setError("Your browser can't share your location. Use “Choose start on map” instead.");
      return;
    }
    setBusy(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const here = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        if (destination) setMode(suggestMode(straightLineKm(here, destination)).mode);
        setOrigin(here);
      },
      () => {
        setBusy(false);
        setError("We couldn't get your location. Allow location access, or choose your start on the map.");
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 }
    );
  }

  if (!destination) {
    return (
      <div className="lmap lmap--empty">
        <h3>Location</h3>
        <p>{address ? `${address}.` : "This listing has no address yet."}</p>
        <p className="lmap__note">The owner hasn't pinned the exact spot on the map yet, so directions aren't available. Use the contact details to ask for the location.</p>
      </div>
    );
  }

  const suggestion = origin ? suggestMode(straightLineKm(origin, destination)) : null;

  return (
    <div className="lmap">
      <div className="lmap__head">
        <h3>Location and directions</h3>
        {address && <p>{address}</p>}
      </div>

      <div className="lmap__controls">
        <button type="button" className="lmap__btn lmap__btn--primary" onClick={useMyLocation} disabled={busy}>
          {origin ? "Update my location" : "Get directions from my location"}
        </button>
        <button
          type="button"
          className={`lmap__btn${pickStart ? " lmap__btn--on" : ""}`}
          onClick={() => setPickStart((v) => !v)}
        >
          {pickStart ? "Tap the map to set your start…" : "Choose start on map"}
        </button>
      </div>

      <div className="lmap__canvas-wrap">
        <div ref={el} className={`lmap__canvas${pickStart ? " lmap__canvas--pick" : ""}`} role="application" aria-label={`Map showing ${title}`} />
      </div>

      {origin && (
        <div className="lmap__modes" role="group" aria-label="How are you travelling?">
          {(Object.keys(MODE_LABEL) as TravelMode[]).map((m) => (
            <button key={m} type="button" className={`lmap__mode${m === mode ? " lmap__mode--on" : ""}`} aria-pressed={m === mode} onClick={() => setMode(m)}>
              {MODE_LABEL[m]}
            </button>
          ))}
        </div>
      )}

      {busy && <p className="lmap__status" role="status">Finding the best route…</p>}
      {error && <p className="lmap__error" role="alert">{error}</p>}

      {route && !busy && (
        <div className="lmap__route">
          <div className="lmap__summary">
            <strong>{formatDuration(route.durationS)}</strong>
            <span>{formatDistance(route.distanceM)} · {MODE_LABEL[route.mode].toLowerCase()}</span>
          </div>
          {suggestion && (
            <p className="lmap__tip">
              <strong>Smart tip:</strong> {suggestion.reason}
              {suggestion.mode !== route.mode && <> Try “{MODE_LABEL[suggestion.mode]}” above.</>}
            </p>
          )}
          <ol className="lmap__steps">
            {route.steps.map((s, i) => (
              <li key={i}>
                <span>{s.text}</span>
                {s.distanceM > 0 && i !== route.steps.length - 1 && <em>{formatDistance(s.distanceM)}</em>}
              </li>
            ))}
          </ol>
        </div>
      )}
    </div>
  );
}
