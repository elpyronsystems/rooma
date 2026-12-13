/**
 * Only origins listed in ALLOWED_ORIGINS (comma-separated) may call the
 * API from a browser. In production an empty list blocks every browser
 * origin instead of allowing all of them.
 */
function buildCorsOptions() {
  const allowedOrigins = (process.env.ALLOWED_ORIGINS || "")
    .split(",")
    .map((o) => o.trim())
    .filter(Boolean);
  const isProduction = process.env.NODE_ENV === "production";

  return {
    origin(origin, callback) {
      // No Origin header: curl, server-to-server, native mobile apps.
      // CORS is a browser protection, so these are allowed; endpoints still
      // need their own authentication.
      if (!origin) return callback(null, true);

      if (allowedOrigins.includes(origin) || (!isProduction && allowedOrigins.length === 0)) {
        return callback(null, true);
      }
      return callback(new Error(`Origin ${origin} is not allowed by CORS`));
    },
    credentials: true,
    methods: ["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization", "X-Requested-With", "X-Rooma-Client"],
    exposedHeaders: ["X-Request-Id", "RateLimit-Limit", "RateLimit-Remaining", "RateLimit-Reset", "Retry-After"],
    maxAge: 600,
  };
}

module.exports = buildCorsOptions;
