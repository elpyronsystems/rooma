// Sends uncaught browser errors to our own API (no third-party script in visitors' browsers).
// Only a short message, trimmed stack and the page path (no query string) are sent.
const BASE_URL = import.meta.env.VITE_API_BASE_URL || "http://localhost:4000/api";
const seen = new Set<string>();
let sent = 0;

function report(message: string, stack?: string) {
  if (sent >= 5 || seen.has(message)) return; // a broken page can't flood the API
  seen.add(message);
  sent++;
  try {
    fetch(`${BASE_URL}/client-errors`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Requested-With": "rooma" },
      body: JSON.stringify({ message: message.slice(0, 300), stack: stack?.slice(0, 2000), page: window.location.pathname }),
      keepalive: true,
    }).catch(() => {});
  } catch { /* reporting must never throw */ }
}

export function startErrorReporter() {
  window.addEventListener("error", (e) => report(e.message || "Unknown error", e.error?.stack));
  window.addEventListener("unhandledrejection", (e) => {
    const r = e.reason;
    report(r instanceof Error ? r.message : String(r), r instanceof Error ? r.stack : undefined);
  });
}
