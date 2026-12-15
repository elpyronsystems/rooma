const rateLimit = require("express-rate-limit");

// All limits are per client IP. req.ip is only the real visitor's address
// because app.js sets "trust proxy" to match our proxies (nginx on
// Beanstalk, plus CloudFront once it's in front).
function limiter(windowMs, max, error) {
  return rateLimit({
    windowMs,
    max,
    message: { error },
    standardHeaders: true,
    legacyHeaders: false,
  });
}

const MIN = 60 * 1000;
const HOUR = 60 * MIN;

// Ceiling for the whole API, to blunt scraping and floods.
const apiLimiter = limiter(15 * MIN, 1000, "Too many requests. Please slow down and try again shortly.");

// Brute-force protection on credentials and codes. Per-account lockout in
// auth.controller.js covers attackers who rotate IPs.
const loginLimiter = limiter(15 * MIN, 10, "Too many login attempts. Please try again later.");
const adminGateLimiter = limiter(15 * MIN, 8, "Too many access code attempts. Please try again later.");
const otpLimiter = limiter(15 * MIN, 10, "Too many verification attempts. Please try again later.");
const signupLimiter = limiter(HOUR, 20, "Too many signup attempts from this IP. Please try again later.");
const refreshLimiter = limiter(15 * MIN, 120, "Too many session refreshes. Please try again later.");
const passwordLimiter = limiter(15 * MIN, 10, "Too many password attempts. Please try again later.");
const mfaLimiter = limiter(15 * MIN, 15, "Too many verification attempts. Please try again later.");
const forgotPasswordLimiter = limiter(HOUR, 5, "Too many reset requests. Please try again later.");

// Abuse-prone writes.
const supportLimiter = limiter(HOUR, 10, "Too many messages sent. Please try again later.");
const uploadLimiter = limiter(HOUR, 60, "Too many uploads. Please try again later.");
const paymentLimiter = limiter(15 * MIN, 20, "Too many payment attempts. Please try again later.");
const listingWriteLimiter = limiter(HOUR, 60, "Too many listing changes. Please try again later.");
const testimonialLimiter = limiter(HOUR, 10, "Too many testimonial requests. Please try again later.");
const reportLimiter = limiter(HOUR, 10, "Too many reports sent. Please try again later.");
const messageLimiter = limiter(15 * MIN, 40, "You are sending messages too quickly. Please wait a moment.");
const viewingLimiter = limiter(HOUR, 10, "Too many viewing requests. Please try again later.");
const studentVerifyLimiter = limiter(HOUR, 12, "Too many verification attempts. Please try again later.");
const savedSearchLimiter = limiter(HOUR, 40, "Too many changes to saved searches. Please try again later.");
const clientErrorLimiter = limiter(HOUR, 30, "Too many error reports.");
const bookingLimiter = limiter(HOUR, 30, "Too many booking requests. Please try again later.");

module.exports = {
  apiLimiter,
  messageLimiter,
  viewingLimiter,
  reportLimiter,
  loginLimiter,
  adminGateLimiter,
  mfaLimiter,
  otpLimiter,
  signupLimiter,
  refreshLimiter,
  passwordLimiter,
  forgotPasswordLimiter,
  supportLimiter,
  uploadLimiter,
  paymentLimiter,
  bookingLimiter,
  clientErrorLimiter,
  studentVerifyLimiter,
  savedSearchLimiter,
  testimonialLimiter,
  listingWriteLimiter,
};
