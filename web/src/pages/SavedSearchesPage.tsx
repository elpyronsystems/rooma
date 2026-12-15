import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Navbar } from "../components/Navbar";
import { useAuth } from "../context/AuthContext";
import { getSavedSearches, setSavedSearchAlerts, deleteSavedSearch, type SavedSearch, type SavedSearchFilters } from "../api/students";
import "./Engage.css";

const TYPE: Record<string, string> = { hostel: "Hostels", hotel: "Hotels", rental: "Rentals", sale: "For sale" };
export function describeFilters(f: SavedSearchFilters): string {
  const parts: string[] = [];
  parts.push(f.type ? TYPE[f.type] : "All listings");
  if (f.search) parts.push(`"${f.search}"`);
  if (f.minPrice) parts.push(`from GHS ${f.minPrice}`);
  if (f.maxPrice) parts.push(`up to GHS ${f.maxPrice}`);
  if (f.bedrooms) parts.push(`${f.bedrooms}+ bedrooms`);
  if (f.furnished === "true") parts.push("furnished");
  if (f.lat !== undefined) parts.push(`within ${f.radiusKm ?? 25} km of you`);
  return parts.join(", ");
}

export function SavedSearchesPage() {
  const { user } = useAuth();
  const [rows, setRows] = useState<SavedSearch[]>([]);
  const [err, setErr] = useState<string | null>(null);
  const load = useCallback(() => { if (user) getSavedSearches().then(setRows).catch(() => setErr("Couldn't load your saved searches.")); }, [user]);
  useEffect(() => { load(); }, [load]);

  async function toggle(s: SavedSearch) {
    try { await setSavedSearchAlerts(s.id, !s.alertsOn); load(); } catch { setErr("Couldn't change that alert."); }
  }
  async function remove(id: string) {
    try { await deleteSavedSearch(id); load(); } catch { setErr("Couldn't delete that search."); }
  }

  return (
    <div className="eng-page">
      <Navbar />
      <div className="eng-wrap">
        <h1>Saved searches</h1>
        <p className="eng-sub">We email you when a new listing matches. Save a search from any listings page.</p>
        {!user && <p><Link to="/login" state={{ redirectTo: "/saved-searches" }}>Log in</Link> to see your saved searches.</p>}
        {err && <p className="eng-err">{err}</p>}
        {user && rows.length === 0 && <p>No saved searches yet. <Link to="/explore">Start exploring</Link>.</p>}
        {rows.map((s) => (
          <div className="eng-card" key={s.id}>
            <strong>{s.name}</strong>
            <p className="eng-muted" style={{ margin: "0.25rem 0 0.75rem" }}>{describeFilters(s.filters)}</p>
            <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
              <button type="button" className="eng-btn eng-btn--ghost" onClick={() => toggle(s)}>{s.alertsOn ? "Email alerts: on" : "Email alerts: off"}</button>
              <button type="button" className="eng-btn eng-btn--ghost" onClick={() => remove(s.id)}>Delete</button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
