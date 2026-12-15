const { captureMessage } = require("../utils/monitoring");

// Browser errors, reported by the site itself so no third-party script runs in visitors' browsers.
// Only a short message, a trimmed stack and the page path are kept (no query string, no user data).
function report(req, res) {
  const clean = (v, n) => String(v ?? "").replace(/[\u0000-\u001f]+/g, " ").slice(0, n);
  const entry = {
    message: clean(req.body.message, 300),
    stack: clean(req.body.stack, 2000),
    page: clean(req.body.page, 200).split("?")[0],
  };
  console.warn("[client-error]", JSON.stringify({ message: entry.message, page: entry.page }));
  captureMessage(`Browser error: ${entry.message}`, entry);
  res.status(204).end();
}
module.exports = { report };
