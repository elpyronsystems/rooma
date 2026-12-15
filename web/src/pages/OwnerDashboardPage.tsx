import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Navbar } from "../components/Navbar";
import { getOwnerStats, type OwnerStats } from "../api/engagement";
import "./Engage.css";

export function OwnerDashboardPage() {
  const [s, setS] = useState<OwnerStats | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => { getOwnerStats().then(setS).catch(() => setErr("Couldn't load your dashboard.")); }, []);

  return (
    <div className="eng-page">
      <Navbar />
      <div className="eng-wrap">
        <h1>Dashboard</h1>
        <p className="eng-sub">How your listings are doing.</p>
        {err && <p className="eng-err">{err}</p>}
        {!s && !err && <p>Loading…</p>}
        {s && (
          <>
            <div className="eng-grid">
              <div className="eng-stat"><b>{s.totals.listings}</b><span>Listings</span></div>
              <div className="eng-stat"><b>{s.totals.views}</b><span>Views</span></div>
              <div className="eng-stat"><b>{s.totals.bookings}</b><span>Bookings</span></div>
              <div className="eng-stat"><b>{s.totals.pendingRequests}</b><span>Waiting for you</span></div>
              <div className="eng-stat"><b>{s.totals.pendingViewings ?? 0}</b><span>Viewing requests</span></div>
              <div className="eng-stat"><b>GHS {s.totals.earned.toLocaleString()}</b><span>Earned (after fees)</span></div>
            </div>
            {s.listings.length === 0 ? <p>No listings yet. <Link to="/listings/new">Create one</Link>.</p> : (
              <div className="eng-card eng-scroll">
                <table className="eng-table">
                  <thead><tr><th>Listing</th><th>Views</th><th>Rating</th><th>Pending</th><th>Confirmed</th><th>Cancelled</th><th>Earned</th><th></th></tr></thead>
                  <tbody>
                    {s.listings.map((l) => (
                      <tr key={l.id}>
                        <td><Link to={`/listings/${l.id}`}>{l.title}</Link></td>
                        <td>{l.views}</td>
                        <td>{l.reviews ? `${l.rating.toFixed(1)} (${l.reviews})` : "-"}</td>
                        <td>{l.pending}</td><td>{l.confirmed}</td><td>{l.cancelled}</td>
                        <td>{l.earned.toLocaleString()}</td>
                        <td>{l.type !== "sale" && <Link to={`/listings/${l.id}/calendar`}>Calendar</Link>}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
