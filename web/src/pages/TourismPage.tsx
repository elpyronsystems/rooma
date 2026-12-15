import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Navbar } from "../components/Navbar";
import { Footer } from "../components/Footer";
import { ListingCard } from "../components/ListingCard";
import { searchListings } from "../api/listings";
import type { Listing, TourismCategory, TourismRegion } from "../api/types";
import { TOURISM_CATEGORIES, TOURISM_REGIONS } from "../utils/tourism";
import { useAuth } from "../context/AuthContext";
import "./TourismPage.css";

const GRADIENTS = [
  "linear-gradient(135deg, #0f766e, #14b8a6)",
  "linear-gradient(135deg, #b45309, #f59e0b)",
  "linear-gradient(135deg, #1e3a8a, #2563eb)",
  "linear-gradient(135deg, #9a3412, #fb923c)",
];

export function TourismPage() {
  const { user } = useAuth();
  const [region, setRegion] = useState<TourismRegion | "">("");
  const [category, setCategory] = useState<TourismCategory | "">("");
  const [sort, setSort] = useState<"newest" | "rating">("rating");
  const [listings, setListings] = useState<Listing[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let gone = false;
    setLoading(true);
    setError(null);
    searchListings({ type: "tourism", ...(region ? { region } : {}), ...(category ? { category } : {}), sort })
      .then((r) => { if (!gone) setListings(Array.isArray(r) ? r : []); })
      .catch(() => { if (!gone) setError("Places couldn't be loaded. Please try again."); })
      .finally(() => { if (!gone) setLoading(false); });
    return () => { gone = true; };
  }, [region, category, sort]);

  const active = TOURISM_REGIONS.find((r) => r.key === region);

  return (
    <div className="tourism-page">
      <Navbar />

      <section className="tourism-hero">
        <h1>Find beautiful places to be in Ghana, Accra, Africa and beyond</h1>
        <p>Tours, parks, beaches, heritage sites and experiences from local operators. Book a visit and pay with Mobile Money.</p>
        {user?.role === "tourism_operator" || user?.role === "admin" ? (
          <Link className="tourism-hero__cta" to="/listings/new">Add a place or experience</Link>
        ) : !user ? (
          <Link className="tourism-hero__cta tourism-hero__cta--ghost" to="/signup">Run tours or an attraction? Sign up as a tourism operator</Link>
        ) : null}
      </section>

      <main className="tourism-body">
        <div className="tourism-regions" role="tablist" aria-label="Where do you want to go?">
          <button type="button" role="tab" aria-selected={region === ""} className={`tourism-region ${region === "" ? "is-active" : ""}`} onClick={() => setRegion("")}>
            <strong>Everywhere</strong>
            <span>All places on Rooma</span>
          </button>
          {TOURISM_REGIONS.map((r) => (
            <button key={r.key} type="button" role="tab" aria-selected={region === r.key} className={`tourism-region ${region === r.key ? "is-active" : ""}`} onClick={() => setRegion(r.key)}>
              <strong>{r.label}</strong>
              <span>{r.blurb}</span>
            </button>
          ))}
        </div>

        <div className="tourism-filters">
          <div className="tourism-chips" aria-label="Category">
            <button type="button" className={`tourism-chip ${category === "" ? "is-active" : ""}`} onClick={() => setCategory("")}>All</button>
            {TOURISM_CATEGORIES.map((c) => (
              <button key={c.key} type="button" className={`tourism-chip ${category === c.key ? "is-active" : ""}`} onClick={() => setCategory(c.key)}>{c.label}</button>
            ))}
          </div>
          <label className="tourism-sort">
            Sort by
            <select value={sort} onChange={(e) => setSort(e.target.value as "newest" | "rating")}>
              <option value="rating">Top rated</option>
              <option value="newest">Newest</option>
            </select>
          </label>
        </div>

        <h2 className="tourism-heading">{active ? `Places in ${active.label}` : "Places to visit"}</h2>

        {error && <p className="tourism-status tourism-status--error">{error}</p>}
        {loading && <p className="tourism-status">Loading places…</p>}
        {!loading && !error && listings.length === 0 && (
          <p className="tourism-status">
            No places here yet. {region || category ? "Try another region or category." : "Operators are being added, check back soon."}
          </p>
        )}
        <div className="tourism-grid">
          {listings.map((l, i) => <ListingCard key={l.id} listing={l} gradient={GRADIENTS[i % GRADIENTS.length]} />)}
        </div>
      </main>
      <Footer />
    </div>
  );
}
