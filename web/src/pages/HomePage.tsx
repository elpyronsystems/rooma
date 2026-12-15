/* Hallmark · macrostructure: Marquee Hero + route story · tone: warm-premium · theme: Rooma blue/navy (existing tokens) */
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Navbar } from "../components/Navbar";
import { PropertyCard } from "../components/PropertyCard";
import { SearchBar } from "../components/SearchBar";
import { TestimonialCarousel } from "../components/TestimonialCarousel";
import { Footer } from "../components/Footer";
import { useAuth } from "../context/AuthContext";
import { searchListings } from "../api/listings";
import type { Listing } from "../api/types";
import { useUserLocation, formatDistance } from "../utils/userLocation";
import "./HomePage.css";

const CATEGORIES = [
  { label: "Hotels", sublabel: "Premium stays for work and rest", to: "/hotels", tone: "blue",
    icon: <path d="M3 21h18M5 21V7l7-4 7 4v14M9 21v-6h6v6" /> },
  { label: "Properties", sublabel: "Homes and apartments to rent or buy", to: "/properties", tone: "green",
    icon: <path d="M3 12l9-9 9 9M5 10v10h14V10" /> },
  { label: "Student hostels", sublabel: "Safe, affordable, close to campus", to: "/hostels", tone: "violet",
    icon: <path d="M3 18v-6a4 4 0 0 1 4-4h10a4 4 0 0 1 4 4v6M3 18h18M6 12V9a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v3" /> },
  { label: "Tourism", sublabel: "Places and experiences worth the trip", to: "/explore", tone: "orange",
    icon: <><circle cx="12" cy="13" r="4" /><path d="M5 7l2-3h10l2 3M3 7h18v13H3z" /></> },
];

const STEPS = [
  { title: "Search by place or need", body: "Type an area, a campus or a landmark. Filter by what you can afford." },
  { title: "See it before you go", body: "Photos, the owner's details, reviews from real guests, and the exact spot on a map with directions." },
  { title: "Book and pay with Mobile Money", body: "Send a booking request, then pay with MTN MoMo, card or bank transfer. The owner is paid straight away." },
];

const PROMISES = [
  { title: "Providers are checked first", body: "A landlord, agent or hotel manager is reviewed by our team before their listings go public.",
    icon: <path d="M12 2l8 4v6c0 5-3.5 8.5-8 10-4.5-1.5-8-5-8-10V6l8-4ZM9.5 12l1.8 1.8L15 10" /> },
  { title: "Directions built in", body: "Every pinned listing shows its location and walking, biking or driving directions. No other app needed.",
    icon: <path d="M12 21s7-6.5 7-11.5A7 7 0 0 0 5 9.5C5 14.5 12 21 12 21Zm0-9.5a2.3 2.3 0 1 0 0-4.6 2.3 2.3 0 0 0 0 4.6Z" /> },
  { title: "Made for how Ghana pays", body: "MTN Mobile Money, Telecel Cash, bank transfer and cards, with receipts for every payment.",
    icon: <path d="M3 7h18v12H3zM3 11h18M7 15h3" /> },
  { title: "Honest reviews", body: "Only people who used Rooma can review, and what you read is what they wrote.",
    icon: <path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9L12 3Z" /> },
];

const TRUST_BADGES = [
  { title: "Verified & Trusted", body: "All listings are verified for your safety",
    icon: <path d="M12 2l8 4v6c0 5-3.5 8.5-8 10-4.5-1.5-8-5-8-10V6l8-4Z" /> },
  { title: "Best Prices", body: "Competitive prices you can trust",
    icon: <path d="M20.6 12.3 12.7 20.2a2 2 0 0 1-2.8 0L3 13.3V4h9.3l8.3 8.3a2 2 0 0 1 0 2.8ZM7 8h.01" /> },
  { title: "24/7 Support", body: "We're here for you anytime, anywhere",
    icon: <path d="M3 12a9 9 0 0 1 18 0M3 12v4a2 2 0 0 0 2 2h1v-7H4a1 1 0 0 0-1 1Zm18 0v4a2 2 0 0 1-2 2h-1v-7h2a1 1 0 0 1 1 1Z" /> },
  { title: "Secure Booking", body: "Book with confidence and peace of mind",
    icon: <path d="M12 2 4 5v6c0 5 3.4 8.4 8 11 4.6-2.6 8-6 8-11V5l-8-3ZM9.5 12l1.8 1.8L15 10" /> },
];

const PLACEHOLDER_GRADIENTS = [
  "linear-gradient(135deg, #1e3a8a, #2563eb)",
  "linear-gradient(135deg, #0f1e3d, #1e3a8a)",
  "linear-gradient(135deg, #2563eb, #60a5fa)",
  "linear-gradient(135deg, #1d4ed8, #0f1e3d)",
];

const BADGE_COLORS: Record<string, string> = {
  NEW: "#ea580c",
  hotel: "#2563eb",
  hostel: "#7c3aed",
  rental: "#16a34a",
  sale: "#0f766e",
};

function timeOfDayGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return "Morning";
  if (hour < 17) return "Afternoon";
  return "Evening";
}

function isRecent(createdAt: string | undefined): boolean {
  if (!createdAt) return false;
  return (Date.now() - new Date(createdAt).getTime()) / 86_400_000 <= 14;
}

function RouteArt() {
  return (
    <svg className="route-art" viewBox="0 0 480 440" role="img" aria-label="A route drawn from where you are to your new place">
      <defs>
        <linearGradient id="route-line" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="var(--color-primary-light)" />
          <stop offset="1" stopColor="#ffffff" />
        </linearGradient>
      </defs>
      <g className="route-art__streets">
        <rect x="30" y="40" width="130" height="90" rx="18" />
        <rect x="190" y="40" width="110" height="60" rx="18" />
        <rect x="330" y="40" width="120" height="110" rx="18" />
        <rect x="30" y="160" width="90" height="120" rx="18" />
        <rect x="150" y="130" width="150" height="100" rx="18" />
        <rect x="330" y="180" width="120" height="80" rx="18" />
        <rect x="30" y="310" width="150" height="90" rx="18" />
        <rect x="210" y="260" width="90" height="140" rx="18" />
        <rect x="330" y="290" width="120" height="110" rx="18" />
      </g>
      <path
        className="route-art__path"
        pathLength="1"
        d="M70 360 C 70 300, 135 300, 135 245 S 180 245, 225 245 S 315 235, 315 170 S 320 110, 385 110"
        fill="none"
        stroke="url(#route-line)"
        strokeWidth="7"
        strokeLinecap="round"
      />
      <g className="route-art__you">
        <circle cx="70" cy="360" r="20" />
        <circle cx="70" cy="360" r="9" />
      </g>
      <g className="route-art__pin" transform="translate(385 110)">
        <path d="M0 0c-26-26-26-62 0-62s26 36 0 62Z" transform="translate(0 4)" />
        <circle cx="0" cy="-32" r="10" />
      </g>
    </svg>
  );
}

export function HomePage() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [featured, setFeatured] = useState<Listing[]>([]);
  const { coords } = useUserLocation();
  const [nearby, setNearby] = useState<Listing[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    if (!coords) {
      setNearby([]);
      return;
    }
    let cancelled = false;
    searchListings({ lat: coords.lat, lng: coords.lng, radiusKm: 25 })
      .then((rows) => !cancelled && setNearby(rows.slice(0, 4)))
      .catch(() => !cancelled && setNearby([]));
    return () => {
      cancelled = true;
    };
  }, [coords]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setIsLoading(true);
      setLoadError(null);
      try {
        const results = await searchListings();
        if (!cancelled) setFeatured(results.slice(0, 4));
      } catch {
        if (!cancelled) setLoadError("Couldn't load listings right now. Please try again shortly.");
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const greeting = user ? `Good ${timeOfDayGreeting().toLowerCase()}, ${user.fullName.split(" ")[0]}` : "Welcome to Rooma";

  function handleSearch(params: { location: string; search: string }) {
    const query = new URLSearchParams();
    if (params.search) query.set("search", params.search);
    if (params.location) query.set("location", params.location);
    navigate(`/hotels?${query.toString()}`);
  }

  function go(e: React.MouseEvent, to: string) {
    e.preventDefault();
    navigate(to);
  }

  return (
    <div className="page home">
      <Navbar />

      <section className="home-hero" aria-labelledby="home-title">
        <div className="home-hero__glow home-hero__glow--a" aria-hidden="true" />
        <div className="home-hero__glow home-hero__glow--b" aria-hidden="true" />

        <div className="home-hero__copy">
          <p className="home-hero__eyebrow">{greeting}</p>
          <h1 id="home-title" className="home-hero__title">
            <span>Find a place</span>
            <span className="home-hero__title-soft">that feels like home.</span>
          </h1>
          <p className="home-hero__lead">
            Hostels, hotels and homes across Ghana, from owners our team has checked. See exactly where it is,
            get directions, and pay with Mobile Money.
          </p>
          <div className="home-hero__ctas">
            <a className="btn-hero btn-hero--solid" href="/hotels" onClick={(e) => go(e, "/hotels")}>Browse places</a>
            <a className="btn-hero btn-hero--ghost" href="/signup" onClick={(e) => go(e, user ? "/listings/new" : "/signup")}>
              {user ? "List your property" : "Create a free account"}
            </a>
          </div>
        </div>

        <div className="home-hero__art">
          <RouteArt />
          <span className="home-chip home-chip--a">Directions built in</span>
          <span className="home-chip home-chip--b">Checked providers</span>
        </div>
      </section>

      <div className="home-search">
        <SearchBar onSearch={handleSearch} />
      </div>

      <section className="home-section" aria-labelledby="cats-title">
        <h2 id="cats-title" className="home-section__title">What are you looking for?</h2>
        <div className="cat-grid">
          {CATEGORIES.map((c) => (
            <a key={c.label} href={c.to} className={`cat-tile cat-tile--${c.tone}`} onClick={(e) => go(e, c.to)}>
              <span className="cat-tile__icon">
                <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">{c.icon}</svg>
              </span>
              <span className="cat-tile__label">{c.label}</span>
              <span className="cat-tile__sub">{c.sublabel}</span>
              <span className="cat-tile__arrow" aria-hidden="true">→</span>
            </a>
          ))}
        </div>
      </section>

      <section className="home-section home-section--tint" aria-labelledby="how-title">
        <h2 id="how-title" className="home-section__title">From search to keys in three steps</h2>
        <ol className="steps">
          {STEPS.map((s, i) => (
            <li className="steps__item" key={s.title}>
              <span className="steps__num">{i + 1}</span>
              <h3>{s.title}</h3>
              <p>{s.body}</p>
            </li>
          ))}
        </ol>
      </section>

      {nearby.length > 0 && (
        <section className="home-section" aria-labelledby="near-title">
          <div className="home-section__row">
            <h2 id="near-title" className="home-section__title">Near you</h2>
            <a className="home-link" href="/near-me" onClick={(e) => go(e, "/near-me")}>See all near you →</a>
          </div>
          <div className="featured__cards">
            {nearby.map((listing, index) => (
              <PropertyCard
                key={listing.id}
                id={listing.id}
                gradient={PLACEHOLDER_GRADIENTS[index % PLACEHOLDER_GRADIENTS.length]}
                imageUrl={listing.media.find((m) => m.mediaType === "image")?.url}
                title={listing.title}
                rating={parseFloat(listing.averageRating) || 0}
                reviewCount={listing.ratingCount}
                location={`${listing.address || "Location not specified"}${listing.distanceKm !== undefined ? ` · ${formatDistance(listing.distanceKm)}` : ""}`}
                price={parseFloat(listing.price).toLocaleString()}
                currency={listing.currency}
                badge={{ label: listing.type.toUpperCase(), color: BADGE_COLORS[listing.type] }}
              />
            ))}
          </div>
        </section>
      )}

      <section className="home-section" aria-labelledby="feat-title">
        <div className="home-section__row">
          <h2 id="feat-title" className="home-section__title">Fresh on Rooma</h2>
          <a className="home-link" href="/hotels" onClick={(e) => go(e, "/hotels")}>View all →</a>
        </div>
        <div className="featured__cards">
          {isLoading && <p className="featured__status">Loading listings…</p>}
          {!isLoading && loadError && <p className="featured__status featured__status--error">{loadError}</p>}
          {!isLoading && !loadError && featured.length === 0 && (
            <p className="featured__status">No listings yet. Be the first to list a place.</p>
          )}
          {!isLoading && !loadError && featured.map((listing, index) => (
            <PropertyCard
              key={listing.id}
              id={listing.id}
              gradient={PLACEHOLDER_GRADIENTS[index % PLACEHOLDER_GRADIENTS.length]}
              imageUrl={listing.media.find((m) => m.mediaType === "image")?.url}
              title={listing.title}
              rating={parseFloat(listing.averageRating) || 0}
              reviewCount={listing.ratingCount}
              location={listing.address || "Location not specified"}
              price={parseFloat(listing.price).toLocaleString()}
              currency={listing.currency}
              badge={isRecent(listing.createdAt) ? { label: "NEW", color: BADGE_COLORS.NEW } : { label: listing.type.toUpperCase(), color: BADGE_COLORS[listing.type] }}
            />
          ))}
        </div>
      </section>

      <section className="home-section home-section--navy" aria-labelledby="promise-title">
        <h2 id="promise-title" className="home-section__title home-section__title--light">Built so you can trust what you see</h2>
        <div className="promise-grid">
          {PROMISES.map((p) => (
            <div className="promise" key={p.title}>
              <span className="promise__icon">
                <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">{p.icon}</svg>
              </span>
              <h3>{p.title}</h3>
              <p>{p.body}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="home-section trust" aria-labelledby="trust-title">
        <h2 id="trust-title" className="home-section__title">Trusted by Thousands</h2>
        <div className="trust__grid">
          {TRUST_BADGES.map((b) => (
            <div className="trust__item" key={b.title}>
              <span className="trust__icon">
                <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">{b.icon}</svg>
              </span>
              <h3>{b.title}</h3>
              <p>{b.body}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="home-voices" aria-label="What people say about Rooma">
        <TestimonialCarousel />
      </section>

      <section className="home-cta">
        <div className="home-cta__inner">
          <h2>Own a hostel, hotel or home?</h2>
          <p>List it on Rooma, reach people who are looking right now, and get paid directly to your Mobile Money or bank account.</p>
          <a className="btn-hero btn-hero--solid" href="/signup" onClick={(e) => go(e, user ? "/listings/new" : "/signup")}>
            {user ? "Add a listing" : "Start listing"}
          </a>
        </div>
      </section>

      <Footer />
    </div>
  );
}
