import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { REPORT_REASONS, reportListing } from "../api/reports";
import { ApiError } from "../api/apiError";
import "./ReportListing.css";

export function ReportListing({ listingId }: { listingId: string }) {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<string>(REPORT_REASONS[0].value);
  const [details, setDetails] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await reportListing(listingId, reason, details.trim());
      setMessage(res.message);
      setOpen(false);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Couldn't send your report. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  if (message) return <p className="report-listing__done">{message}</p>;

  return (
    <div className="report-listing">
      {!open ? (
        user ? (
          <button type="button" className="report-listing__link" onClick={() => setOpen(true)}>
            Report this listing
          </button>
        ) : (
          <p className="report-listing__hint">
            <Link to="/login">Log in</Link> to report a listing.
          </p>
        )
      ) : (
        <form className="report-listing__form" onSubmit={submit}>
          <label htmlFor="report-reason">What's wrong with this listing?</label>
          <select id="report-reason" value={reason} onChange={(e) => setReason(e.target.value)}>
            {REPORT_REASONS.map((r) => (
              <option key={r.value} value={r.value}>{r.label}</option>
            ))}
          </select>
          <label htmlFor="report-details">Details (optional)</label>
          <textarea id="report-details" rows={3} maxLength={1000} value={details} onChange={(e) => setDetails(e.target.value)} />
          {error && <p role="alert" className="report-listing__error">{error}</p>}
          <div className="report-listing__actions">
            <button type="submit" disabled={busy}>{busy ? "Sending…" : "Send report"}</button>
            <button type="button" className="report-listing__cancel" onClick={() => setOpen(false)}>Cancel</button>
          </div>
        </form>
      )}
    </div>
  );
}
