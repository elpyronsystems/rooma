const bcrypt = require("bcryptjs");
const prisma = require("../config/prisma");
const { verifyAccessToken } = require("../utils/jwt");
const { isSessionActive, sameDevice, revokeSession } = require("../utils/sessions");
const { recordAudit } = require("../utils/audit");
const { ACTIVITY_WRITE_INTERVAL, REAUTH_WINDOW, LOCKOUT } = require("../config/security");

const SESSION_SELECT = {
  id: true,
  revokedAt: true,
  expiresAt: true,
  lastUsedAt: true,
  createdAt: true,
  reauthAt: true,
  deviceKey: true,
  user: { select: { id: true, role: true, phoneNumber: true, isSuspended: true } },
};

/**
 * Verifies the Bearer access token, then checks the server-side session
 * behind it on every request:
 * - the session must not be logged out, revoked, expired or idle too long;
 * - the request must come from the same device the session was created on
 *   (a token copied to another machine is rejected and the session killed);
 * - the user must not be suspended.
 * The role on req.user comes from the database, not from the token.
 */
async function requireAuth(req, res, next) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith("Bearer ")) {
    return res.status(401).json({ error: "Missing or invalid Authorization header" });
  }

  let payload;
  try {
    payload = verifyAccessToken(header.slice(7));
  } catch {
    return res.status(401).json({ error: "Invalid or expired token" });
  }
  if (!payload.sid) {
    return res.status(401).json({ error: "Invalid or expired token" });
  }

  try {
    const session = await prisma.session.findUnique({ where: { id: payload.sid }, select: SESSION_SELECT });
    const now = Date.now();
    if (!session || session.user.id !== payload.id || !isSessionActive(session, session.user, now)) {
      return res.status(401).json({ error: "Your session has ended. Please log in again." });
    }
    if (!sameDevice(session, req)) {
      await revokeSession(session.id, "device_mismatch");
      await recordAudit({
        actorId: session.user.id,
        action: "auth.session_hijack_blocked",
        entityType: "session",
        entityId: session.id,
        metadata: { ip: req.ip, userAgent: (req.get("user-agent") || "").slice(0, 300) },
      });
      return res.status(401).json({ error: "Your session has ended. Please log in again." });
    }
    if (session.user.isSuspended) {
      return res.status(403).json({ error: "This account has been suspended. Contact support for help." });
    }

    // Track activity for the idle timeout without a write on every request.
    if (now - session.lastUsedAt.getTime() > ACTIVITY_WRITE_INTERVAL) {
      prisma.session
        .update({ where: { id: session.id }, data: { lastUsedAt: new Date(now), lastIpAddress: req.ip || null } })
        .catch(() => {});
    }

    req.user = {
      id: session.user.id,
      role: session.user.role,
      phone_number: session.user.phoneNumber,
      sid: session.id,
    };
    req.session = session;
    next();
  } catch (err) {
    next(err);
  }
}

/**
 * Like requireAuth, but a missing or bad token just means "anonymous"
 * instead of an error. For public pages that show a bit more to the owner.
 */
async function optionalAuth(req, res, next) {
  if (!req.headers.authorization) return next();
  return requireAuth(req, { status: () => ({ json: () => next() }) }, next);
}

/**
 * Restricts a route to specific roles. Use after requireAuth.
 * Example: requireRole("admin", "hotel_manager", "institution", "real_estate", "tourism_operator")
 */
function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user || !allowedRoles.includes(req.user.role)) {
      return res.status(403).json({ error: "You do not have permission to perform this action" });
    }
    next();
  };
}

/**
 * Cookie-authenticated endpoints (refresh, logout) need a defence against
 * cross-site request forgery. Requiring a custom header forces the browser
 * to send a CORS preflight, which only our allowed origins pass. Native
 * apps already send X-Rooma-Client, which counts too.
 */
function requireCsrfHeader(req, res, next) {
  if (req.get("x-requested-with") === "rooma" || req.get("x-rooma-client") === "mobile") {
    return next();
  }
  return res.status(403).json({ error: "Missing request header" });
}

/**
 * For sensitive changes (where money is paid out): even a hijacked
 * session can't make them without the account password. Accounts with no
 * password (Google/Microsoft only) must have signed in within the last 10
 * minutes instead. Use after requireAuth. Reads and removes
 * req.body.currentPassword.
 */
async function requireReauth(req, res, next) {
  try {
    const supplied = req.body?.currentPassword;
    if (req.body) delete req.body.currentPassword;

    const user = await prisma.user.findUnique({ where: { id: req.user.id } });
    if (!user) return res.status(401).json({ error: "Your session has ended. Please log in again." });

    if (!user.passwordHash) {
      const recent = Math.max(req.session.createdAt.getTime(), req.session.reauthAt?.getTime() ?? 0);
      if (Date.now() - recent <= REAUTH_WINDOW) return next();
      return res.status(403).json({
        error: "For your security, log out and sign in again, then make this change within 10 minutes.",
        code: "REAUTH_REQUIRED",
      });
    }

    if (user.lockedUntil && user.lockedUntil > new Date()) {
      return res.status(429).json({ error: "Too many wrong passwords. Try again in a few minutes." });
    }
    if (typeof supplied !== "string" || !supplied || !(await bcrypt.compare(supplied, user.passwordHash))) {
      const failures = (user.failedLoginCount ?? 0) + 1;
      const lock = failures >= LOCKOUT.maxFailures;
      await prisma.user.update({
        where: { id: user.id },
        data: lock
          ? { failedLoginCount: 0, lockedUntil: new Date(Date.now() + LOCKOUT.duration) }
          : { failedLoginCount: failures },
      });
      await recordAudit({
        actorId: user.id,
        action: "auth.reauth_failed",
        entityType: "user",
        entityId: user.id,
        metadata: { ip: req.ip, path: req.originalUrl },
      });
      return res.status(403).json({ error: "Enter your current password to confirm this change.", code: "REAUTH_REQUIRED" });
    }

    await prisma.session.update({ where: { id: req.session.id }, data: { reauthAt: new Date() } }).catch(() => {});
    next();
  } catch (err) {
    next(err);
  }
}

module.exports = {
  optionalAuth, requireAuth, requireRole, requireCsrfHeader, requireReauth };
