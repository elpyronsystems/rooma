import { useState } from "react";
import { Link } from "react-router-dom";
import "./CookieNotice.css";

const KEY = "rooma.cookieNotice.v1";

function alreadySeen(): boolean {
  try {
    return localStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
}

/** Rooma only uses the one cookie that keeps you signed in, so this is a notice, not a choice. */
export function CookieNotice() {
  const [hidden, setHidden] = useState(alreadySeen);
  if (hidden) return null;

  function dismiss() {
    try {
      localStorage.setItem(KEY, "1");
    } catch {
      // Storage blocked: the notice just shows again next visit.
    }
    setHidden(true);
  }

  return (
    <div className="cookie-notice" role="region" aria-label="Cookie notice">
      <p>
        Rooma uses one essential cookie to keep you signed in securely. We don't use advertising or tracking cookies.{" "}
        <Link to="/privacy#cookies">Learn more</Link>
      </p>
      <button type="button" onClick={dismiss}>Got it</button>
    </div>
  );
}
