import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Navbar } from "../components/Navbar";
import { ListingCard } from "../components/ListingCard";
import { searchListings } from "../api/listings";
import type { Listing } from "../api/types";
import { requestLocation, useUserLocation } from "../utils/userLocation";
import "./CategoryListingsPage.css";

import type { ListingKind as ListingType } from "../api/types";
const TYPES: { key: ListingType | "all"; label: string }[] = [
  { key: "all", label: "All" },
  { key: "hostel", label: "Hostels" },
  { key: "hotel", label: "Hotels" },
  { key: "rental", label: "Rentals" },
  { key: "sale", label: "For Sale" },
  { key: "tourism", label: "Tourism" },
];
const RADII = [2, 5, 10, 25, 50];
const GRADIENTS = [
  "linear-gradient(135deg, #1e3a8a, #2563eb)",
  "linear-gradient(135deg, #0f1e3d, #1e3a8a)",
  "linear-gradient(135deg, #2563eb, #60a5fa)",
  "linear-gradient(135deg, #1d4ed8, #0f1e3d)",
];

/** Every listed place around the visitor, nearest first. */
export function NearMePage() {
  const { coords, status } = useUserLocation();
  const [type, setType] = useState<ListingType | "all">("all");
  const [radiusKm, setRadiusKm] = useState(10);
  const [listings, setListings] = useState<Listing[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  const [askError, setAskError] = useState<string | null>(null);

  useEffect(() => {
    if (!coords) return;
    let cancelled = false;
    setLoading(true);
    setError(null);
    searchListings({ type: type === "all" ? undefined : type, lat: coords.lat, lng: coords.lng, radiusKm })
      .then((rows) => !cancelled && setListings(rows))
      .catch(() => !cancelled && setError("Couldn't load places near you right now. Please try again shortly."))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [coords, type, radiusKm]);

  async function allow() {
    setAsking(true);
    setAskError(null);
    try {
      await requestLocation();
    } catch {
      setAskError("We couldn't get your location. Allow it in your browser's site settings and try again.");
    } finally {
      setAsking(false);
    }
  }

  return (
    <div className="category-page">
      <Navbar />
      <section className="category-hero">
        <div className="category-hero__overlay" />
        <div className="category-hero__content">
          <h1>Places near you</h1>
          <p>Everything listed around you, nearest first, so you can pick without searching street by street.</p>
        </div>
      </section>

      <div className="category-body">
        {!coords ? (
          <div className="category-status" style={{ textAlign: "center", padding: "3rem 1rem" }}>
            <p>
              {status === "declined"
                ? "Location is blocked for Rooma in your browser. Allow it in the site settings, then try again."
                : "Allow your location to see the places around you."}
            </p>
            <button type="button" className="btn-primary" onClick={allow} disabled={asking}>
              {asking ? "Finding you…" : "Use my location"}
            </button>
            {askError && <p className="category-status--error">{askError}</p>}
            <p style={{ marginTop: "1rem" }}>
              Or <Link to="/explore">browse everything</Link>.
            </p>
          </div>
        ) : (
          <>
            <div className="category-pills">
              {TYPES.map((t) => (
                <button
                  key={t.key}
                  type="button"
                  className={`category-pill${type === t.key ? " category-pill--active" : ""}`}
                  onClick={() => setType(t.key)}
                >
                  {t.label}
                </button>
              ))}
              <label className="category-sidebar__group" style={{ display: "inline-flex", alignItems: "center", gap: "0.5rem", marginLeft: "auto" }}>
                Within
                <select value={radiusKm} onChange={(e) => setRadiusKm(Number(e.target.value))}>
                  {RADII.map((r) => (
                    <option key={r} value={r}>{r} km</option>
                  ))}
                </select>
              </label>
            </div>

            <p className="category-results-count">{loading ? "Looking around you…" : `${listings.length} places within ${radiusKm} km`}</p>
            {error && <p className="category-status category-status--error">{error}</p>}

            {!loading && !error && listings.length === 0 && (
              <p className="category-status">
                Nothing with a pinned location within {radiusKm} km yet. Try a wider area or{" "}
                <Link to="/explore">browse everything</Link>.
              </p>
            )}

            <div className="category-grid">
              {loading
                ? Array.from({ length: 6 }).map((_, i) => <div key={i} className="listing-card listing-card--skeleton" />)
                : listings.map((l, i) => <ListingCard key={l.id} listing={l} gradient={GRADIENTS[i % GRADIENTS.length]} />)}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
