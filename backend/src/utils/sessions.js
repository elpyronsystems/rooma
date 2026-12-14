const crypto = require("crypto");
const prisma = require("../config/prisma");
const { signAccessToken } = require("./jwt");
const { deviceKey } = require("./device");
const {
  sessionPolicyFor,
  REFRESH_COOKIE,
  REFRESH_COOKIE_PATH,
  REFRESH_REUSE_GRACE,
} = require("../config/security");

function newOpaqueToken() {
  return crypto.randomBytes(32).toString("base64url");
}

function hashToken(token) {
  return crypto.createHash("sha256").update(token).digest("hex");
}

/**
 * Starts a new session for a user who just proved who they are (password,
 * OAuth, or a password reset). Also enforces the per-role device limit
 * (admins: one device) and reports whether this device is new for the
 * account, so the caller can send a "new sign-in" email.
 */
async function createSession(user, req) {
  const refreshToken = newOpaqueToken();
  const policy = sessionPolicyFor(user.role);
  const key = deviceKey(req);

  const seenBefore = await prisma.session.findFirst({
    where: { userId: user.id, deviceKey: key },
    select: { id: true },
  });

  const session = await prisma.session.create({
    data: {
      userId: user.id,
      tokenHash: hashToken(refreshToken),
      expiresAt: new Date(Date.now() + policy.absolute),
      deviceKey: key,
      userAgent: (req.get("user-agent") || "").slice(0, 300) || null,
      ipAddress: req.ip || null,
      lastIpAddress: req.ip || null,
    },
  });

  // Keep only the newest maxSessions sessions.
  const active = await prisma.session.findMany({
    where: { userId: user.id, revokedAt: null, expiresAt: { gt: new Date() } },
    orderBy: { createdAt: "desc" },
    select: { id: true },
  });
  const excess = (active || []).slice(policy.maxSessions).map((s) => s.id).filter((id) => id !== session.id);
  if (excess.length > 0) {
    await prisma.session.updateMany({
      where: { id: { in: excess } },
      data: { revokedAt: new Date(), revokeReason: "session_limit" },
    });
  }

  return {
    session,
    refreshToken,
    accessToken: signAccessToken(user, session.id),
    isNewDevice: !seenBefore,
  };
}

/**
 * True when the request comes from the same kind of device the session
 * was created on. A mismatch means the token was most likely copied.
 */
function sameDevice(session, req) {
  return session.deviceKey === deviceKey(req);
}

function isSessionActive(session, user, now = Date.now()) {
  if (!session || session.revokedAt) return false;
  if (session.expiresAt.getTime() <= now) return false;
  const policy = sessionPolicyFor(user.role);
  if (now - session.lastUsedAt.getTime() > policy.idle) return false;
  return true;
}

async function revokeSession(sessionId, reason) {
  await prisma.session.updateMany({
    where: { id: sessionId, revokedAt: null },
    data: { revokedAt: new Date(), revokeReason: reason },
  });
}

async function revokeAllSessions(userId, reason, exceptSessionId) {
  await prisma.session.updateMany({
    where: { userId, revokedAt: null, ...(exceptSessionId ? { id: { not: exceptSessionId } } : {}) },
    data: { revokedAt: new Date(), revokeReason: reason },
  });
}

/**
 * Exchanges a refresh token for a new pair (rotation). Each refresh token
 * works once. If an already-rotated token comes back after the grace
 * window, someone kept a copy of it: the whole session is revoked.
 *
 * Returns { status: "ok", user, session, accessToken, refreshToken } or
 * { status: "invalid" | "reused" | "inactive" | "suspended" }.
 */
async function rotateSession(refreshToken, req) {
  const hash = hashToken(refreshToken);
  const now = Date.now();

  let session = await prisma.session.findUnique({ where: { tokenHash: hash }, include: { user: true } });

  if (!session) {
    const previous = await prisma.session.findUnique({ where: { prevTokenHash: hash } });
    if (!previous) return { status: "invalid" };
    const withinGrace = previous.rotatedAt && now - previous.rotatedAt.getTime() < REFRESH_REUSE_GRACE;
    if (!withinGrace) {
      await revokeSession(previous.id, "refresh_token_reuse");
      return { status: "reused", userId: previous.userId, sessionId: previous.id };
    }
    return { status: "invalid" };
  }

  const { user } = session;
  if (!sameDevice(session, req)) {
    await revokeSession(session.id, "device_mismatch");
    return { status: "device_mismatch", userId: user.id, sessionId: session.id, user };
  }
  if (!isSessionActive(session, user, now)) {
    await revokeSession(session.id, "expired");
    return { status: "inactive" };
  }
  if (user.isSuspended) {
    await revokeAllSessions(user.id, "suspended");
    return { status: "suspended" };
  }

  const nextToken = newOpaqueToken();
  // Conditional update on the old hash: if two requests race with the
  // same token, only one of them wins the rotation.
  const { count } = await prisma.session.updateMany({
    where: { id: session.id, tokenHash: hash, revokedAt: null },
    data: {
      prevTokenHash: hash,
      tokenHash: hashToken(nextToken),
      rotatedAt: new Date(now),
      lastUsedAt: new Date(now),
      lastIpAddress: req.ip || null,
    },
  });
  if (count === 0) return { status: "invalid" };

  return {
    status: "ok",
    user,
    session,
    refreshToken: nextToken,
    accessToken: signAccessToken(user, session.id),
  };
}

function refreshCookieOptions(session) {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: REFRESH_COOKIE_PATH,
    expires: session.expiresAt,
  };
}

function setRefreshCookie(res, refreshToken, session) {
  res.cookie(REFRESH_COOKIE, refreshToken, refreshCookieOptions(session));
}

function clearRefreshCookie(res) {
  res.clearCookie(REFRESH_COOKIE, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: REFRESH_COOKIE_PATH,
  });
}

/**
 * Browsers get the refresh token only as an httpOnly cookie that page
 * scripts can't read. Native apps (no cookie jar) send
 * "X-Rooma-Client: mobile" and receive it in the JSON body instead.
 */
function isMobileClient(req) {
  return req.get("x-rooma-client") === "mobile";
}

function readRefreshToken(req) {
  if (isMobileClient(req)) return req.body?.refreshToken || null;
  return req.cookies?.[REFRESH_COOKIE] || null;
}

function publicUser(user) {
  return {
    id: user.id,
    fullName: user.fullName,
    role: user.role,
    phoneNumber: user.phoneNumber,
    email: user.email,
    emailVerified: Boolean(user.emailVerifiedAt),
    phoneVerified: Boolean(user.phoneVerified),
    // Providers (landlord / agent / hotel manager) are reviewed by an admin.
    providerApproved: Boolean(user.providerApprovedAt) || user.role === "admin" || user.role === "seeker",
  };
}

/**
 * Sends a freshly issued session to the client in the right form for
 * browser vs mobile.
 */
function sendSession(req, res, { user, session, accessToken, refreshToken }, status = 200) {
  const body = { accessToken, user: publicUser(user) };
  if (isMobileClient(req)) {
    body.refreshToken = refreshToken;
  } else {
    setRefreshCookie(res, refreshToken, session);
  }
  res.status(status).json(body);
}

module.exports = {
  sameDevice,
  hashToken,
  newOpaqueToken,
  createSession,
  rotateSession,
  isSessionActive,
  revokeSession,
  revokeAllSessions,
  readRefreshToken,
  clearRefreshCookie,
  sendSession,
  publicUser,
};
