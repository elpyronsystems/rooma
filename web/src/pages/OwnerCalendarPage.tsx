import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Navbar } from "../components/Navbar";
import { getBlocks, addBlock, removeBlock, newCalendarToken, type ListingBlock } from "../api/calendar";
import { ApiError } from "../api/apiError";
import "./Engage.css";

const fmt = (d: string) => new Date(d).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });

export function OwnerCalendarPage() {
  const { id = "" } = useParams();
  const [blocks, setBlocks] = useState<ListingBlock[]>([]);
  const [token, setToken] = useState<string | null>(null);
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [note, setNote] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const r = await getBlocks(id);
      setBlocks(r.blocks); setToken(r.calendarToken);
    } catch (e) { setErr(e instanceof ApiError ? e.message : "Couldn't load the calendar."); }
  }, [id]);
  useEffect(() => { load(); }, [load]);

  async function add() {
    setBusy(true); setErr(null);
    try { await addBlock(id, start, end || start, note.trim()); setStart(""); setEnd(""); setNote(""); await load(); }
    catch (e) { setErr(e instanceof ApiError ? e.message : "Couldn't block those dates."); }
    finally { setBusy(false); }
  }
  async function remove(blockId: string) {
    try { await removeBlock(id, blockId); await load(); } catch { setErr("Couldn't remove that period."); }
  }
  async function rotate() {
    if (token && !window.confirm("Make a new calendar link? Apps using the old link will stop updating.")) return;
    try { const r = await newCalendarToken(id); setToken(r.calendarToken); } catch { setErr("Couldn't create the link."); }
  }

  const feedUrl = token ? `${import.meta.env.VITE_API_BASE_URL ?? "http://localhost:4000/api"}/listings/${id}/calendar.ics?token=${token}` : null;

  return (
    <div className="eng-page">
      <Navbar />
      <div className="eng-wrap">
        <p className="eng-muted"><Link to="/listings/mine">Back to my listings</Link></p>
        <h1>Availability calendar</h1>
        <p className="eng-sub">Block dates when this listing can't be booked, such as maintenance or stays you took offline. Guests see those dates as unavailable.</p>

        <div className="eng-card">
          <div className="eng-row">
            <label>From<input type="date" value={start} onChange={(e) => setStart(e.target.value)} /></label>
            <label>To (last blocked day)<input type="date" min={start} value={end} onChange={(e) => setEnd(e.target.value)} /></label>
            <label>Note<input value={note} maxLength={200} onChange={(e) => setNote(e.target.value)} placeholder="Repairs" /></label>
            <button type="button" className="eng-btn" disabled={busy || !start} onClick={add}>Block dates</button>
          </div>
          {err && <p className="eng-err" role="alert">{err}</p>}
        </div>

        <div className="eng-card">
          <h2 style={{ marginTop: 0 }}>Blocked periods</h2>
          {blocks.length === 0 ? <p className="eng-muted">Nothing blocked.</p> : (
            <div className="eng-scroll"><table className="eng-table"><tbody>
              {blocks.map((b) => (
                <tr key={b.id}>
                  <td>{fmt(b.startDate)}{b.startDate.slice(0, 10) !== b.endDate.slice(0, 10) && ` to ${fmt(b.endDate)}`}</td>
                  <td>{b.note}</td>
                  <td><button type="button" className="eng-btn eng-btn--ghost" onClick={() => remove(b.id)}>Remove</button></td>
                </tr>
              ))}
            </tbody></table></div>
          )}
        </div>

        <div className="eng-card">
          <h2 style={{ marginTop: 0 }}>Show bookings in Google or Apple Calendar</h2>
          <p className="eng-muted">Add this private link as a calendar subscription. It lists booked and blocked dates only, never guest names. Keep it private: anyone with the link can see your dates.</p>
          {feedUrl ? <code className="eng-code">{feedUrl}</code> : <p className="eng-muted">No link yet.</p>}
          <p><button type="button" className="eng-btn eng-btn--ghost" onClick={rotate}>{token ? "Make a new link" : "Create link"}</button></p>
        </div>
      </div>
    </div>
  );
}
