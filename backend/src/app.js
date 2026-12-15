const crypto = require("crypto");
const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const morgan = require("morgan");
const cookieParser = require("cookie-parser");

const authRoutes = require("./routes/auth.routes");
const listingsRoutes = require("./routes/listings.routes");
const bookingsRoutes = require("./routes/bookings.routes");
const mediaRoutes = require("./routes/media.routes");
const documentsRoutes = require("./routes/documents.routes");
const ratingsRoutes = require("./routes/ratings.routes");
const reportsRoutes = require("./routes/reports.routes");
const calendarRoutes = require("./routes/calendar.routes");
const viewingsRoutes = require("./routes/viewings.routes");
const listingViewingsRoutes = require("./routes/listingViewings.routes");
const conversationsRoutes = require("./routes/conversations.routes");
const ownerRoutes = require("./routes/owner.routes");
const clientErrorsRoutes = require("./routes/clientErrors.routes");
const studentsRoutes = require("./routes/students.routes");
const savedSearchesRoutes = require("./routes/savedSearches.routes");
const savedListingsRoutes = require("./routes/savedListings.routes");
const contactRoutes = require("./routes/contact.routes");
const supportRoutes = require("./routes/support.routes");
const testimonialsRoutes = require("./routes/testimonials.routes");
const adminRoutes = require("./routes/admin.routes");
const paymentsRoutes = require("./routes/payments.routes");
const payoutRoutes = require("./routes/payout.routes");
const errorHandler = require("./middleware/errorHandler");
const { apiLimiter } = require("./middleware/rateLimit");
const buildCorsOptions = require("./config/cors");
const { uuidParams } = require("./middleware/uuidParams");

const app = express();

app.disable("x-powered-by");

// Number of proxies in front of the app whose X-Forwarded-For we trust:
// 1 = Beanstalk's nginx (default), 2 = CloudFront + nginx. Getting this
// right is what makes rate limits and audit logs see the real client IP
// instead of the proxy's, without letting clients spoof their IP.
app.set("trust proxy", Number(process.env.TRUST_PROXY ?? 1));

// Correlates a request across logs; returned to the client so support
// can look up a specific failure.
app.use((req, res, next) => {
  const incoming = req.get("x-request-id");
  req.id = incoming && /^[\w-]{8,64}$/.test(incoming) ? incoming : crypto.randomUUID();
  res.set("X-Request-Id", req.id);
  next();
});

// The API only ever returns JSON, so the strictest possible policy.
app.use(
  helmet({
    contentSecurityPolicy: {
      useDefaults: false,
      directives: { defaultSrc: ["'none'"], frameAncestors: ["'none'"], baseUri: ["'none'"], formAction: ["'none'"] },
    },
    strictTransportSecurity: { maxAge: 31536000, includeSubDomains: true },
    referrerPolicy: { policy: "no-referrer" },
    crossOriginResourcePolicy: { policy: "same-site" },
  })
);
app.use(cors(buildCorsOptions()));
app.use(express.json({ limit: "100kb" }));
app.use(cookieParser());

morgan.token("id", (req) => req.id);
app.use(
  morgan(
    process.env.NODE_ENV === "production"
      ? ':id :remote-addr ":method :url HTTP/:http-version" :status :res[content-length] :response-time ms ":user-agent"'
      : "dev"
  )
);

app.get("/health", (req, res) => res.json({ status: "ok" }));
// Deeper check for uptime monitors: also proves the database answers.
app.get("/ready", async (req, res) => {
  try {
    const prisma = require("./config/prisma");
    await Promise.race([prisma.$queryRaw`SELECT 1`, new Promise((_, rej) => setTimeout(() => rej(new Error("db timeout")), 4000))]);
    res.json({ status: "ok", database: "ok" });
  } catch {
    res.status(503).json({ status: "degraded", database: "down" });
  }
});

// Responses carry personal data and tokens: never let browsers or proxies
// cache them.
app.use("/api", (req, res, next) => {
  res.set("Cache-Control", "no-store");
  next();
});
app.use("/api", apiLimiter);

uuidParams(app); // covers ids in the mount paths, e.g. /api/listings/:listingId/media
app.use("/api/auth", authRoutes);
app.use("/api/listings", listingsRoutes);
app.use("/api/listings/:listingId/media", mediaRoutes);
app.use("/api/listings/:listingId/documents", documentsRoutes);
app.use("/api/listings/:listingId/ratings", ratingsRoutes);
app.use("/api/listings/:listingId/report", reportsRoutes);
app.use("/api/listings/:listingId", calendarRoutes);
app.use("/api/listings/:listingId", listingViewingsRoutes);
app.use("/api/viewings", viewingsRoutes);
app.use("/api/conversations", conversationsRoutes);
app.use("/api/owner", ownerRoutes);
app.use("/api/bookings", bookingsRoutes);
app.use("/api/client-errors", clientErrorsRoutes);
app.use("/api/students", studentsRoutes);
app.use("/api/saved-searches", savedSearchesRoutes);
app.use("/api/saved-listings", savedListingsRoutes);
app.use("/api/contact", contactRoutes);
app.use("/api/support", supportRoutes);
app.use("/api/testimonials", testimonialsRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/payments", paymentsRoutes);
app.use("/api/payout", payoutRoutes);

app.use((req, res) => res.status(404).json({ error: "Route not found" }));
app.use(errorHandler);

module.exports = app;
