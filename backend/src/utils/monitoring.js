// Error monitoring. Does nothing until SENTRY_DSN is set, so it costs nothing and
// can't break the app. Personal data is kept out: no cookies, headers, bodies or IPs.
let Sentry = null;

function initMonitoring() {
  if (!process.env.SENTRY_DSN) return false;
  try {
    Sentry = require("@sentry/node");
    Sentry.init({
      dsn: process.env.SENTRY_DSN,
      environment: process.env.NODE_ENV || "development",
      release: process.env.APP_VERSION || undefined,
      sendDefaultPii: false,
      tracesSampleRate: 0,
      beforeSend(event) {
        if (event.request) { delete event.request.cookies; delete event.request.headers; delete event.request.data; delete event.request.query_string; }
        if (event.user) delete event.user;
        return event;
      },
    });
    return true;
  } catch (err) {
    console.error("Monitoring could not start:", err.message);
    Sentry = null;
    return false;
  }
}

function captureError(err, context = {}) {
  if (!Sentry) return;
  try { Sentry.withScope((scope) => { scope.setContext("rooma", context); Sentry.captureException(err); }); } catch { /* never throw from here */ }
}

function captureMessage(message, context = {}) {
  if (!Sentry) return;
  try { Sentry.withScope((scope) => { scope.setContext("rooma", context); Sentry.captureMessage(message, "warning"); }); } catch { /* ignore */ }
}

module.exports = { initMonitoring, captureError, captureMessage };
