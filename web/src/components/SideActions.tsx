import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate, useLocation } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { requestViewing, startConversation } from "../api/engagement";
import { ApiError } from "../api/apiError";
import type { Listing } from "../api/types";
import "../pages/Engage.css";

const PROVIDER = ["landlord", "agent", "hotel_manager", "institution", "real_estate", "tourism_operator"];

/** Message the provider, and for properties, ask for a viewing. Seekers only. */
export function SideActions({ listing }: { listing: Listing }) {
  const { t } = useTranslation();
  const { user } = useAuth();
  const navigate = useNavigate();
  const loc = useLocation();
  const [open, setOpen] = useState<"msg" | "view" | null>(null);
  const [text, setText] = useState("");
  const [date, setDate] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  if (user && (PROVIDER.includes(user.role) || user.id === listing.owner?.id)) return null;
  const canView = listing.type === "sale" || listing.type === "rental";
  const today = new Date().toISOString().slice(0, 10);

  function need() {
    if (!user) { navigate("/login", { state: { redirectTo: loc.pathname } }); return true; }
    return false;
  }

  async function sendMsg() {
    setBusy(true); setErr(null);
    try {
      const c = await startConversation(listing.id, text.trim());
      navigate(`/messages?c=${c.id}`);
    } catch (e) { setErr(e instanceof ApiError ? e.message : "Couldn't send your message."); }
    finally { setBusy(false); }
  }
  async function sendView() {
    setBusy(true); setErr(null);
    try {
      await requestViewing(listing.id, date, text.trim() || undefined);
      setDone("Viewing request sent. The provider will confirm by email or SMS.");
      setOpen(null); setText("");
    } catch (e) { setErr(e instanceof ApiError ? e.message : "Couldn't send your request."); }
    finally { setBusy(false); }
  }

  return (
    <div className="eng-card">
      <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
        <button type="button" className="eng-btn eng-btn--ghost" onClick={() => { if (!need()) { setOpen(open === "msg" ? null : "msg"); setErr(null); } }}>{t("booking.messageProvider")}</button>
        {canView && <button type="button" className="eng-btn eng-btn--ghost" onClick={() => { if (!need()) { setOpen(open === "view" ? null : "view"); setErr(null); } }}>{t("booking.requestViewing")}</button>}
      </div>
      {done && <p className="eng-ok">{done}</p>}
      {open === "msg" && (
        <div className="side-action">
          <label className="side-action__title" htmlFor="sa-msg">Your message</label>
          <textarea id="sa-msg" rows={3} maxLength={1000} value={text} onChange={(e) => setText(e.target.value)} placeholder="Is this still available?" />
          <button type="button" className="eng-btn" disabled={busy || text.trim().length < 2} onClick={sendMsg}>{busy ? "Sending…" : "Send message"}</button>
        </div>
      )}
      {open === "view" && (
        <div className="side-action">
          <label className="side-action__title" htmlFor="sa-date">Preferred date</label>
          <input id="sa-date" type="date" min={today} value={date} onChange={(e) => setDate(e.target.value)} />
          <label htmlFor="sa-note">Note (optional)</label>
          <textarea id="sa-note" rows={2} maxLength={500} value={text} onChange={(e) => setText(e.target.value)} />
          <button type="button" className="eng-btn" disabled={busy || !date} onClick={sendView}>{busy ? "Sending…" : "Request viewing"}</button>
        </div>
      )}
      {err && <p className="eng-err" role="alert">{err}</p>}
      <p className="eng-muted" style={{ margin: "0.5rem 0 0" }}>Keep chats and payments on Rooma so you stay protected.</p>
    </div>
  );
}
