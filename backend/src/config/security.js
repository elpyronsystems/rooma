// Central security settings. Durations are in milliseconds unless named
// otherwise. Admin sessions are deliberately short: an admin account can
// change roles, suspend users and confirm payments.
const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

const ACCESS_TOKEN_TTL = process.env.JWT_EXPIRES_IN || "15m";
const JWT_ISSUER = "rooma-api";
const JWT_AUDIENCE = "rooma";

// idle: signed out after this long with no requests.
// absolute: signed out after this long no matter what.
// maxSessions: how many devices can be signed in at once. An admin can
// only be signed in on one device; a new admin login ends the old one.
const SESSION_POLICY = {
  admin: { idle: 30 * MINUTE, absolute: 8 * HOUR, maxSessions: 1 },
  default: { idle: 1 * DAY, absolute: 14 * DAY, maxSessions: 5 },
};

function sessionPolicyFor(role) {
  return role === "admin" ? SESSION_POLICY.admin : SESSION_POLICY.default;
}

// The __Secure- prefix makes browsers reject this cookie unless it was set
// over HTTPS with the Secure flag, so a lookalike cookie can't be planted
// over plain HTTP or by a sibling subdomain without it.
const REFRESH_COOKIE = process.env.NODE_ENV === "production" ? "__Secure-rooma_rt" : "rooma_rt";
const REFRESH_COOKIE_PATH = "/api/auth";

// A rotated refresh token replayed within this window is treated as a
// harmless race (two tabs refreshing at once), not as theft.
const REFRESH_REUSE_GRACE = 30 * 1000;

const LOCKOUT = { maxFailures: 5, duration: 10 * MINUTE };

// Changing payout details needs the password again unless the user signed
// in (or re-confirmed) within this window.
const REAUTH_WINDOW = 10 * MINUTE;

// How often a request refreshes a session's "last active" time.
const ACTIVITY_WRITE_INTERVAL = 60 * 1000;
// Signup codes: 8 characters from an alphabet without look-alikes (no 0/O,
// 1/I/L), so ~1 trillion combinations, valid 10 minutes, 5 wrong tries each.
const OTP = {
  length: 8,
  alphabet: "ABCDEFGHJKMNPQRSTUVWXYZ23456789",
  maxAttempts: 5,
  ttl: 10 * MINUTE,
  resendCooldown: 60 * 1000,
  maxPerHour: 5,
};
const PASSWORD_RESET_TTL = 30 * MINUTE;
const BCRYPT_ROUNDS = 12;

/**
 * Refuses to start in production with missing or weak secrets, instead of
 * running with tokens anyone could forge.
 */
function assertSecureConfig() {
  const problems = [];
  for (const name of ["JWT_SECRET", "DATABASE_URL"]) {
    if (!process.env[name]) problems.push(`${name} is not set`);
  }
  if (process.env.JWT_SECRET && process.env.JWT_SECRET.length < 32) {
    problems.push("JWT_SECRET must be at least 32 characters");
  }
  if (!process.env.ALLOWED_ORIGINS) problems.push("ALLOWED_ORIGINS is not set");

  if (problems.length === 0) return;
  const message = `Insecure configuration: ${problems.join("; ")}`;
  if (process.env.NODE_ENV === "production") {
    throw new Error(message);
  }
  console.warn(`WARNING: ${message} (allowed outside production)`);
}

module.exports = {
  ACCESS_TOKEN_TTL,
  JWT_ISSUER,
  JWT_AUDIENCE,
  sessionPolicyFor,
  REFRESH_COOKIE,
  REFRESH_COOKIE_PATH,
  REFRESH_REUSE_GRACE,
  LOCKOUT,
  REAUTH_WINDOW,
  ACTIVITY_WRITE_INTERVAL,
  OTP,
  PASSWORD_RESET_TTL,
  BCRYPT_ROUNDS,
  assertSecureConfig,
};
