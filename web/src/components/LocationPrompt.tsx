import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { browserLocationPermission, requestLocation, useUserLocation } from "../utils/userLocation";
import "./LocationPrompt.css";

const ASKED_KEY = "rooma.location.asked";
const ASK_AFTER_MS = 2500;

/**
 * Whenever someone logs in, offers to use their location so Rooma can list
 * the places closest to them first. If the browser already has permission,
 * it just gets the position quietly.
 */
export function LocationPrompt() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { coords } = useUserLocation();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const dialog = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!user || user.role === "admin") return;
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      try {
        if (sessionStorage.getItem(ASKED_KEY)) return;
        sessionStorage.setItem(ASKED_KEY, "1");
      } catch {
        /* storage blocked: ask at most once per page load below */
      }
      const permission = await browserLocationPermission();
      if (cancelled) return;
      if (permission === "denied") return; // they said no in the browser; don't nag
      if (permission === "granted") {
        if (!coords) requestLocation().catch(() => undefined);
        return;
      }
      if (!coords) setOpen(true);
    }, ASK_AFTER_MS);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  useEffect(() => {
    if (!open) return;
    dialog.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  async function allow() {
    setBusy(true);
    setError(null);
    try {
      await requestLocation();
      setOpen(false);
      navigate("/near-me");
    } catch {
      setError("We couldn't get your location. You can allow it in your browser settings, or browse all places instead.");
    } finally {
      setBusy(false);
    }
  }

  if (!open) return null;

  return (
    <div className="loc-backdrop">
      <div className="loc-dialog" role="dialog" aria-modal="true" aria-labelledby="loc-title" tabIndex={-1} ref={dialog}>
        <span className="loc-dialog__icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <path d="M12 21s7-6.5 7-11.5A7 7 0 0 0 5 9.5C5 14.5 12 21 12 21Zm0-9.5a2.3 2.3 0 1 0 0-4.6 2.3 2.3 0 0 0 0 4.6Z" />
          </svg>
        </span>
        <h2 id="loc-title">See places near you</h2>
        <p>
          Allow your location and Rooma will show every listed place around you, nearest first. No more searching
          street by street. We use it only to sort what you see and never store it.
        </p>
        {error && <p className="loc-dialog__error" role="alert">{error}</p>}
        <div className="loc-dialog__actions">
          <button type="button" className="btn-primary" onClick={allow} disabled={busy}>
            {busy ? "Finding you…" : "Allow location"}
          </button>
          <button type="button" className="loc-dialog__later" onClick={() => setOpen(false)}>Not now</button>
        </div>
      </div>
    </div>
  );
}
