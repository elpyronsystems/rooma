// Central error handler: consistent JSON errors, no stack traces or
// internals to the client in production, and a request id to quote to
// support.
const { captureError } = require("../utils/monitoring");

function errorHandler(err, req, res, next) {
  if (res.headersSent) return next(err);

  if (err.name === "MulterError") {
    return res.status(400).json({ error: `Upload error: ${err.message}` });
  }
  if (err.message && err.message.includes("not allowed by CORS")) {
    return res.status(403).json({ error: "This origin is not permitted to access the API." });
  }
  if (err.type === "entity.parse.failed") {
    return res.status(400).json({ error: "Request body is not valid JSON." });
  }
  if (err.type === "entity.too.large") {
    return res.status(413).json({ error: "Request body is too large." });
  }
  // Prisma unique constraint violation
  if (err.code === "P2002") {
    return res.status(409).json({ error: "That record already exists." });
  }
  // Prisma record not found
  if (err.code === "P2025") {
    return res.status(404).json({ error: "Not found." });
  }

  const status = err.status || err.statusCode || 500;
  if (status >= 500) {
    console.error(`[${req.id}]`, err);
    captureError(err, { requestId: req.id, method: req.method, path: req.path, status });
  }
  const message =
    process.env.NODE_ENV === "production" && status >= 500 ? "Something went wrong. Please try again." : err.message;

  res.status(status).json({ error: message, ...(status >= 500 ? { requestId: req.id } : {}) });
}

module.exports = errorHandler;
