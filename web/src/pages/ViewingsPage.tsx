import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Navbar } from "../components/Navbar";
import { useAuth } from "../context/AuthContext";
import { getMyViewings, getOwnerViewings, answerViewing, type Viewing } from "../api/engagement";
import "./Engage.css";

const PROVIDER = ["landlord", "agent", "hotel_manager", "institution", "real_estate", "tourism_operator"];

export function ViewingsPage() {
  const { user } = useAuth();
  const isProvider = !!user && PROVIDER.includes(user.role);
  const [rows, setRows] = useState<Viewing[]>([]);
  const [err, setErr] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!user) { setLoading(false); return; }
    try { setRows(await (isProvider ? getOwnerViewings() : getMyViewings())); }
    catch { setErr("Couldn't load viewings."); }
    finally { setLoading(false); }
  }, [user, isProvider]);
  useEffect(() => { load(); }, [load]);

  async function answer(id: string, status: "confirmed" | "declined") {
    try { await answerViewing(id, status); await load(); } catch { setErr("Couldn't update that request."); }
  }

  return (
    <div className="eng-page">
      <Navbar />
      <div className="eng-wrap">
        <h1>Viewings</h1>
        <p className="eng-sub">{isProvider ? "People who want to see your properties." : "Viewings you have asked for."}</p>
        {!user && <p><Link to="/login" state={{ redirectTo: "/viewings" }}>Log in</Link> to see your viewings.</p>}
        {err && <p className="eng-err">{err}</p>}
        {user && loading && <p>Loading…</p>}
        {user && !loading && rows.length === 0 && <p>No viewing requests yet.</p>}
        {rows.map((v) => (
          <div className="eng-card" key={v.id}>
            <strong><Link to={`/listings/${v.listing.id}`}>{v.listing.title}</Link></strong>
            <p style={{ margin: "0.25rem 0" }}>{new Date(v.preferredDate).toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" })} · {v.status}</p>
            {v.note && <p className="eng-muted">“{v.note}”</p>}
            {isProvider && v.user && <p className="eng-muted">{v.user.fullName}{v.user.phoneNumber ? ` · ${v.user.phoneNumber}` : ""}</p>}
            {isProvider && v.status === "pending" && (
              <div style={{ display: "flex", gap: "0.5rem" }}>
                <button type="button" className="eng-btn" onClick={() => answer(v.id, "confirmed")}>Confirm</button>
                <button type="button" className="eng-btn eng-btn--ghost" onClick={() => answer(v.id, "declined")}>Decline</button>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
