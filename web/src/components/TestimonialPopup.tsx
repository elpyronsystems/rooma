import { useEffect, useRef, useState } from "react";
import { useAuth } from "../context/AuthContext";
import { isTestimonialDue, snoozeTestimonial, submitTestimonial } from "../api/testimonials";
import "./TestimonialPopup.css";

const SHOW_AFTER_MS = 25_000; // let people use Rooma first
const SESSION_KEY = "rooma_testimonial_checked";

/** Once a week, politely asks signed-in people how Rooma is working for them. */
export function TestimonialPopup() {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [rating, setRating] = useState(0);
  const [quote, setQuote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const dialog = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!user) return;
    try {
      if (sessionStorage.getItem(SESSION_KEY)) return;
    } catch {
      /* storage blocked: fall through and ask the server */
    }
    let timer = 0;
    let tries = 0;
    const check = async () => {
      // Never stack two pop-ups: if the location question is still open, wait a bit.
      if (document.querySelector(".loc-backdrop") && tries++ < 6) {
        timer = window.setTimeout(check, 15_000);
        return;
      }
      try {
        sessionStorage.setItem(SESSION_KEY, "1");
      } catch {
        /* ignore */
      }
      try {
        if (await isTestimonialDue()) setOpen(true);
      } catch {
        /* never bother the user if the check fails */
      }
    };
    timer = window.setTimeout(check, SHOW_AFTER_MS);
    return () => window.clearTimeout(timer);
  }, [user]);

  useEffect(() => {
    if (open) dialog.current?.focus();
  }, [open]);

  async function later() {
    setOpen(false);
    try {
      await snoozeTestimonial();
    } catch {
      /* the pop-up will simply ask again next visit */
    }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (rating < 1) return setError("Please choose a star rating.");
    if (quote.trim().length < 20) return setError("Please write at least a sentence (20 characters).");
    setBusy(true);
    setError(null);
    try {
      await submitTestimonial({ quote: quote.trim(), rating });
      setDone(true);
      window.setTimeout(() => setOpen(false), 3500);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't send that. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  if (!open || !user) return null;

  return (
    <div className="tpop__backdrop" onKeyDown={(e) => e.key === "Escape" && !done && later()}>
      <div className="tpop" role="dialog" aria-modal="true" aria-labelledby="tpop-title" tabIndex={-1} ref={dialog}>
        {done ? (
          <div className="tpop__done">
            <h2 id="tpop-title">Thank you, {user.fullName.split(" ")[0]}.</h2>
            <p>Your words help others choose with confidence. Our team will review them before they appear on Rooma.</p>
          </div>
        ) : (
          <form onSubmit={submit}>
            <h2 id="tpop-title">How is Rooma working for you?</h2>
            <p className="tpop__lead">It takes a minute, and it helps the next person find a place they can trust.</p>

            <div className="tpop__stars" role="radiogroup" aria-label="Your rating">
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  type="button"
                  role="radio"
                  aria-checked={rating === n}
                  aria-label={`${n} star${n > 1 ? "s" : ""}`}
                  className={`tpop__star${n <= rating ? " tpop__star--on" : ""}`}
                  onClick={() => setRating(n)}
                >
                  <svg viewBox="0 0 24 24" width="30" height="30" fill="currentColor"><path d="m12 2.5 2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.3 6.1 20.5l1.2-6.5L2.5 9.4l6.6-.9z" /></svg>
                </button>
              ))}
            </div>

            <label className="tpop__label" htmlFor="tpop-quote">Tell us about your experience</label>
            <textarea
              id="tpop-quote"
              value={quote}
              onChange={(e) => setQuote(e.target.value)}
              maxLength={400}
              rows={4}
              placeholder="What did you find, book or list on Rooma, and how did it go?"
            />
            <div className="tpop__count">{quote.length}/400</div>

            {error && <p className="tpop__error" role="alert">{error}</p>}

            <div className="tpop__actions">
              <button type="button" className="tpop__later" onClick={later}>Maybe later</button>
              <button type="submit" className="tpop__send" disabled={busy}>{busy ? "Sending…" : "Share my experience"}</button>
            </div>
            <p className="tpop__fine">Shown publicly with your first name and last initial only, after our team approves it.</p>
          </form>
        )}
      </div>
    </div>
  );
}
