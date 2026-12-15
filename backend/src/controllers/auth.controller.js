const crypto = require("crypto");
const bcrypt = require("bcryptjs");
const prisma = require("../config/prisma");
const { verifyOAuthIdToken } = require("../utils/oauth");
const { verifyAccessToken } = require("../utils/jwt");
const { recordAudit } = require("../utils/audit");
const { sendPasswordResetEmail, sendSecurityNotice } = require("../utils/securityEmails");
const { sendOtpEmail } = require("../utils/email");
const { generateCode, hashCode, codesMatch } = require("../utils/otp");
const {
  createSession,
  rotateSession,
  revokeSession,
  revokeAllSessions,
  readRefreshToken,
  clearRefreshCookie,
  sendSession,
  hashToken,
  newOpaqueToken,
  publicUser,
} = require("../utils/sessions");
const { hasMfa, signMfaToken } = require("../utils/mfa");
const { passwordWeakness } = require("../utils/passwordPolicy");
const { deviceKeyFromUserAgent } = require("../utils/device");
const { LOCKOUT, OTP, PASSWORD_RESET_TTL, BCRYPT_ROUNDS } = require("../config/security");

function weakPassword(res, message) {
  return res.status(400).json({ error: "Validation failed", issues: [{ field: "password", message }] });
}

/**
 * Emails the account owner when they sign in from a browser/OS
 * combination the account hasn't used before.
 */
function notifyIfNewDevice(user, issued, req) {
  if (!issued.isNewDevice) return;
  const [browser, os] = deviceKeyFromUserAgent(req.get("user-agent")).split(":");
  sendSecurityNotice(
    user,
    "New sign-in to your account",
    `Your Rooma account was just signed in to from a new device (${browser} on ${os}, IP ${req.ip}). If this was you, you can ignore this email. If not, reset your password now and sign out all devices from Account Security.`
  ).catch(() => {});
}

// Compared against when the account doesn't exist, so a wrong phone
// number takes as long as a wrong password and can't be told apart.
const DUMMY_HASH = bcrypt.hashSync("rooma-timing-equaliser", BCRYPT_ROUNDS);

function generateOtp() {
  return String(crypto.randomInt(100000, 1000000));
}

function safeEqual(a, b) {
  const ha = crypto.createHash("sha256").update(String(a)).digest();
  const hb = crypto.createHash("sha256").update(String(b)).digest();
  return crypto.timingSafeEqual(ha, hb);
}

function audit(user, action, req, metadata = {}) {
  return recordAudit({
    actorId: user.id,
    action,
    entityType: "user",
    entityId: user.id,
    metadata: { ip: req.ip, ...metadata },
  });
}

const normaliseEmail = (email) => (email ? email.trim().toLowerCase() : null);

/**
 * Creates a fresh signup code for a user and emails it. The code is stored
 * hashed. Returns whether the email went out (the person can ask for
 * another one if it didn't).
 */
async function issueSignupCode(user) {
  const code = generateCode();
  // Only the newest code counts: close any older unused ones.
  await prisma.smsVerification.updateMany({
    where: { userId: user.id, verifiedAt: null },
    data: { expiresAt: new Date() },
  });
  await prisma.smsVerification.create({
    data: { userId: user.id, code: hashCode(code), purpose: "signup", expiresAt: new Date(Date.now() + OTP.ttl) },
  });
  const result = await sendOtpEmail(user.email, user.fullName, code).catch(() => ({ sent: false }));
  if (!result?.sent && process.env.NODE_ENV !== "production") {
    // Local development only: lets you sign up without an email service.
    console.log(`[dev] signup code for ${user.email}: ${code}`);
  }
  return Boolean(result?.sent);
}

async function createUserWithOtp(data) {
  const passwordHash = await bcrypt.hash(data.password, BCRYPT_ROUNDS);
  const user = await prisma.user.create({
    data: {
      fullName: data.fullName,
      phoneNumber: data.phoneNumber,
      email: normaliseEmail(data.email),
      passwordHash,
      role: data.role,
      passwordChangedAt: new Date(),
    },
  });
  await issueSignupCode(user);
  return user;
}

async function emailTaken(email) {
  if (!email) return false;
  const found = await prisma.user.findFirst({ where: { email: { equals: email, mode: "insensitive" } } });
  return Boolean(found);
}

/**
 * POST /api/auth/signup
 */
async function signup(req, res, next) {
  try {
    const { fullName, phoneNumber, email, password, role } = req.body;

    const weakness = await passwordWeakness(password, { fullName, phoneNumber, email });
    if (weakness) return weakPassword(res, weakness);

    const existing = await prisma.user.findUnique({ where: { phoneNumber } });
    if (existing || (await emailTaken(normaliseEmail(email)))) {
      return res.status(409).json({ error: "An account with this phone number or email already exists" });
    }

    const user = await createUserWithOtp({ fullName, phoneNumber, email, password, role: role || "seeker" });

    res.status(201).json({
      message: "Signup successful. Enter the code we emailed you to verify your account.",
      userId: user.id,
    });
  } catch (err) {
    next(err);
  }
}


const jwt = require("jsonwebtoken");

const GATE_AUDIENCE = "rooma-admin-gate";
const GATE_TTL = "15m";

function adminCodeConfigured() {
  return (process.env.ADMIN_ACCESS_CODE || "").length >= 16;
}

function verifyGateToken(token) {
  if (!token || typeof token !== "string") return false;
  try {
    jwt.verify(token, process.env.JWT_SECRET, { algorithms: ["HS256"], audience: GATE_AUDIENCE });
    return true;
  } catch {
    return false;
  }
}

/**
 * POST /api/auth/admin-gate
 * First gate for the admin area. The right access code returns a 15-minute
 * pass that admin login and admin signup both require. Wrong codes are
 * rate-limited per IP and recorded.
 */
async function adminGate(req, res, next) {
  try {
    if (!adminCodeConfigured()) {
      return res.status(403).json({ error: "Admin access is not available." });
    }
    if (!safeEqual(req.body.accessCode, process.env.ADMIN_ACCESS_CODE)) {
      await recordAudit({ action: "auth.admin_gate_failed", entityType: "user", metadata: { ip: req.ip } }).catch(() => {});
      return res.status(403).json({ error: "Invalid access code" });
    }
    const gateToken = jwt.sign({ gate: "admin" }, process.env.JWT_SECRET, {
      algorithm: "HS256",
      expiresIn: GATE_TTL,
      audience: GATE_AUDIENCE,
    });
    res.json({ gateToken });
  } catch (err) {
    next(err);
  }
}

/** POST /api/auth/admin-login: normal login, but only past the gate, and only for admins. */
function adminLogin(req, res, next) {
  if (!verifyGateToken(req.body.gateToken)) {
    return res.status(403).json({ error: "Enter the admin access code first." });
  }
  req.adminGate = true;
  return login(req, res, next);
}

/**
 * POST /api/auth/admin-signup
 * Off unless ADMIN_SIGNUP_ENABLED=true AND a strong ADMIN_ACCESS_CODE
 * (16+ characters) is set on the server. The normal way to make an admin
 * is `npm run make-admin -- <phone>` or promotion by an existing admin.
 */
async function adminSignup(req, res, next) {
  try {
    const code = process.env.ADMIN_ACCESS_CODE || "";
    if (process.env.ADMIN_SIGNUP_ENABLED !== "true" || code.length < 16) {
      return res.status(403).json({ error: "Admin self-signup is turned off. Ask an existing admin to grant access." });
    }

    const { fullName, phoneNumber, email, password, gateToken } = req.body;
    if (!verifyGateToken(gateToken)) {
      return res.status(403).json({ error: "Enter the admin access code first." });
    }

    const weakness = await passwordWeakness(password, { fullName, phoneNumber, email });
    if (weakness) return weakPassword(res, weakness);

    const existing = await prisma.user.findUnique({ where: { phoneNumber } });
    if (existing || (await emailTaken(normaliseEmail(email)))) {
      return res.status(409).json({ error: "An account with this phone number or email already exists" });
    }

    const user = await createUserWithOtp({ fullName, phoneNumber, email, password, role: "admin" });
    await audit(user, "auth.admin_self_signup", req);

    res.status(201).json({
      message: "Admin account created. Enter the code we emailed you to verify your account.",
      userId: user.id,
    });
  } catch (err) {
    next(err);
  }
}

/**
 * POST /api/auth/verify-otp
 * Each code allows OTP.maxAttempts wrong guesses, then it's dead.
 */
async function verifyOtp(req, res, next) {
  try {
    const { userId, code } = req.body;

    const verification = await prisma.smsVerification.findFirst({
      where: { userId, verifiedAt: null, expiresAt: { gt: new Date() } },
      orderBy: { createdAt: "desc" },
    });

    if (!verification) {
      return res.status(400).json({ error: "That code is invalid or has expired. Request a new one." });
    }

    // Count the attempt BEFORE checking the code, in one atomic step, so a
    // burst of parallel guesses can't squeeze extra tries past the limit.
    const counted = await prisma.smsVerification.updateMany({
      where: { id: verification.id, attempts: { lt: OTP.maxAttempts } },
      data: { attempts: { increment: 1 } },
    });
    if (counted.count !== 1) {
      return res.status(400).json({ error: "Too many wrong attempts. Please request a new code." });
    }

    if (!codesMatch(code, verification.code)) {
      return res.status(400).json({ error: "That code is invalid or has expired. Request a new one." });
    }

    await prisma.$transaction([
      prisma.smsVerification.update({ where: { id: verification.id }, data: { verifiedAt: new Date() } }),
      prisma.user.update({ where: { id: userId }, data: { emailVerifiedAt: new Date() } }),
    ]);

    res.json({ message: "Email verified successfully" });
  } catch (err) {
    next(err);
  }
}

/**
 * POST /api/auth/resend-code
 * Sends a new code to an account that hasn't verified yet. The answer is
 * always the same, so this can't be used to find out which accounts exist.
 */
async function resendCode(req, res, next) {
  try {
    const { userId } = req.body;
    const generic = { message: "If that account is waiting for verification, a new code is on its way." };

    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user || user.emailVerifiedAt || user.phoneVerified || !user.email) {
      return res.json(generic);
    }

    const recent = await prisma.smsVerification.findMany({
      where: { userId, purpose: "signup", createdAt: { gt: new Date(Date.now() - 60 * 60 * 1000) } },
      orderBy: { createdAt: "desc" },
    });
    if (recent.length >= OTP.maxPerHour) {
      return res.status(429).json({ error: "Too many codes requested. Please try again in an hour." });
    }
    if (recent[0] && Date.now() - recent[0].createdAt.getTime() < OTP.resendCooldown) {
      return res.status(429).json({ error: "Please wait a minute before asking for another code." });
    }

    await issueSignupCode(user);
    res.json(generic);
  } catch (err) {
    next(err);
  }
}

const PHONE_PATTERN = /^0\d{9}$/;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Resolves a login identifier (phone, email, or full name) to one user.
 * Full name isn't unique: if several accounts share it, refuse to guess.
 */
async function resolveLoginUser(identifier) {
  const trimmed = identifier.trim();

  if (PHONE_PATTERN.test(trimmed)) {
    return { user: await prisma.user.findUnique({ where: { phoneNumber: trimmed } }), ambiguous: false };
  }
  if (EMAIL_PATTERN.test(trimmed)) {
    return {
      user: await prisma.user.findFirst({ where: { email: { equals: trimmed, mode: "insensitive" } } }),
      ambiguous: false,
    };
  }

  const matches = await prisma.user.findMany({
    where: { fullName: { equals: trimmed, mode: "insensitive" } },
    take: 2,
  });
  if (matches.length === 1) return { user: matches[0], ambiguous: false };
  if (matches.length > 1) return { user: null, ambiguous: true };
  return { user: null, ambiguous: false };
}

function minutesLeft(date) {
  return Math.max(1, Math.ceil((date.getTime() - Date.now()) / 60000));
}

/**
 * POST /api/auth/login
 */
async function login(req, res, next) {
  try {
    const { identifier, password } = req.body;
    const { user, ambiguous } = await resolveLoginUser(identifier);

    if (ambiguous) {
      return res.status(409).json({
        error: "More than one account shares that name. Please log in with your phone number or email instead.",
      });
    }

    if (!user || !user.passwordHash) {
      await bcrypt.compare(password, DUMMY_HASH);
      if (user && !user.passwordHash) {
        return res.status(401).json({
          error: "This account signs in with Google or Microsoft. Use that option instead of a password.",
        });
      }
      return res.status(401).json({ error: "Invalid login details" });
    }

    if (user.lockedUntil && user.lockedUntil > new Date()) {
      return res.status(429).json({
        error: `Too many failed attempts. This account is locked for ${minutesLeft(user.lockedUntil)} more minute(s).`,
      });
    }

    const validPassword = await bcrypt.compare(password, user.passwordHash);
    if (!validPassword) {
      const failures = (user.failedLoginCount ?? 0) + 1;
      const lock = failures >= LOCKOUT.maxFailures;
      await prisma.user.update({
        where: { id: user.id },
        data: lock
          ? { failedLoginCount: 0, lockedUntil: new Date(Date.now() + LOCKOUT.duration) }
          : { failedLoginCount: failures },
      });
      await audit(user, lock ? "auth.account_locked" : "auth.login_failed", req, { failures });
      if (lock) {
        sendSecurityNotice(
          user,
          "Account temporarily locked",
          `Your Rooma account was locked for ${LOCKOUT.duration / 60000} minutes after several wrong password attempts.`
        ).catch(() => {});
      }
      return res.status(401).json({ error: "Invalid login details" });
    }

    // Admins can only sign in through the access-code gate; the gate only admits admins.
    if (user.role === "admin" && !req.adminGate) {
      return res.status(403).json({ error: "Admins sign in from the admin page." });
    }
    if (req.adminGate && user.role !== "admin") {
      return res.status(401).json({ error: "Invalid login details" });
    }

    if (!user.phoneVerified && !user.emailVerifiedAt) {
      return res.status(403).json({
        error: "Please verify your email before logging in. Check your inbox for the code.",
        code: "VERIFY_REQUIRED",
        userId: user.id,
        email: user.email,
      });
    }
    if (user.isSuspended) {
      return res.status(403).json({ error: "This account has been suspended. Contact support for help." });
    }

    // Accounts that turned on a second step stop here until they finish it.
    // Admins get here only after the access-code gate; for them the second
    // step is fingerprint / face ID only (no authenticator app).
    const passkeyCount = await prisma.webauthnCredential.count({ where: { userId: user.id } });
    const isAdmin = user.role === "admin";
    if (hasMfa({ ...user, totpEnabledAt: isAdmin ? null : user.totpEnabledAt }, passkeyCount)) {
      return res.json({
        mfaRequired: true,
        mfaToken: signMfaToken(user.id),
        methods: { passkey: passkeyCount > 0, authenticatorApp: !isAdmin && Boolean(user.totpEnabledAt) },
      });
    }

    await completeLogin(user, req, res);
  } catch (err) {
    next(err);
  }
}

/** Final step of a sign-in, once every required check has passed. */
async function completeLogin(user, req, res) {
  if (user.failedLoginCount || user.lockedUntil) {
    await prisma.user.update({ where: { id: user.id }, data: { failedLoginCount: 0, lockedUntil: null } });
  }
  const issued = await createSession(user, req);
  await audit(user, "auth.login", req, { sessionId: issued.session.id });
  notifyIfNewDevice(user, issued, req);
  sendSession(req, res, { user, ...issued });
}

/**
 * POST /api/auth/refresh
 * Rotates the refresh token (cookie for browsers, body for the mobile app)
 * and returns a new access token plus the current user.
 */
async function refresh(req, res, next) {
  try {
    const token = readRefreshToken(req);
    if (!token) {
      return res.status(401).json({ error: "Not signed in" });
    }

    const result = await rotateSession(token, req);

    if (result.status === "ok") {
      return sendSession(req, res, result);
    }

    clearRefreshCookie(res);
    if (result.status === "reused") {
      await recordAudit({
        actorId: result.userId,
        action: "auth.refresh_token_reuse",
        entityType: "session",
        entityId: result.sessionId,
        metadata: { ip: req.ip },
      });
    }
    if (result.status === "device_mismatch") {
      await recordAudit({
        actorId: result.userId,
        action: "auth.session_hijack_blocked",
        entityType: "session",
        entityId: result.sessionId,
        metadata: { ip: req.ip, userAgent: (req.get("user-agent") || "").slice(0, 300) },
      });
      sendSecurityNotice(
        result.user,
        "Blocked a suspicious sign-in",
        "Someone tried to use your Rooma session from a different device, so we signed that session out. If you didn't just switch devices, change your password."
      ).catch(() => {});
    }
    if (result.status === "suspended") {
      return res.status(403).json({ error: "This account has been suspended. Contact support for help." });
    }
    return res.status(401).json({ error: "Your session has ended. Please log in again." });
  } catch (err) {
    next(err);
  }
}

/**
 * POST /api/auth/logout
 * Ends this device's session. Works even with an expired access token,
 * because it also accepts the refresh token. Always clears the cookie.
 */
async function logout(req, res, next) {
  try {
    const token = readRefreshToken(req);
    if (token) {
      const session = await prisma.session.findUnique({ where: { tokenHash: hashToken(token) } });
      if (session) await revokeSession(session.id, "logout");
    }

    const header = req.headers.authorization;
    if (header && header.startsWith("Bearer ")) {
      try {
        const payload = verifyAccessToken(header.slice(7));
        if (payload.sid) await revokeSession(payload.sid, "logout");
      } catch {
        // Expired or invalid access token: nothing more to revoke.
      }
    }

    clearRefreshCookie(res);
    res.status(204).end();
  } catch (err) {
    next(err);
  }
}

/**
 * POST /api/auth/logout-all
 * Signs the user out on every device, including this one.
 */
async function logoutAll(req, res, next) {
  try {
    await revokeAllSessions(req.user.id, "logout_all");
    await audit(req.user, "auth.logout_all", req);
    clearRefreshCookie(res);
    res.status(204).end();
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/auth/me
 */
async function me(req, res, next) {
  try {
    const user = await prisma.user.findUnique({ where: { id: req.user.id } });
    if (!user) return res.status(404).json({ error: "User not found" });
    res.json({ ...publicUser(user), hasPassword: Boolean(user.passwordHash) });
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/auth/sessions
 * The signed-in devices for this account, so a user can spot one they
 * don't recognise and end it.
 */
async function listSessions(req, res, next) {
  try {
    const sessions = await prisma.session.findMany({
      where: { userId: req.user.id, revokedAt: null, expiresAt: { gt: new Date() } },
      orderBy: { lastUsedAt: "desc" },
    });
    res.json(
      sessions.map((s) => ({
        id: s.id,
        userAgent: s.userAgent,
        ipAddress: s.ipAddress,
        createdAt: s.createdAt,
        lastUsedAt: s.lastUsedAt,
        current: s.id === req.user.sid,
      }))
    );
  } catch (err) {
    next(err);
  }
}

/**
 * DELETE /api/auth/sessions/:id
 */
async function deleteSession(req, res, next) {
  try {
    const session = await prisma.session.findUnique({ where: { id: req.params.id } });
    if (!session || session.userId !== req.user.id) {
      return res.status(404).json({ error: "Session not found" });
    }
    await revokeSession(session.id, "revoked_by_user");
    await audit(req.user, "auth.session_revoked", req, { sessionId: session.id });
    res.status(204).end();
  } catch (err) {
    next(err);
  }
}

/**
 * POST /api/auth/change-password
 * Needs the current password. Signs out every other device.
 */
async function changePassword(req, res, next) {
  try {
    const { currentPassword, newPassword } = req.body;
    const user = await prisma.user.findUnique({ where: { id: req.user.id } });

    if (!user || !user.passwordHash) {
      return res.status(400).json({
        error: "This account signs in with Google or Microsoft. Use 'Forgot password' to add a password.",
      });
    }
    if (!(await bcrypt.compare(currentPassword, user.passwordHash))) {
      await audit(user, "auth.change_password_failed", req);
      return res.status(400).json({ error: "Your current password is incorrect" });
    }
    if (await bcrypt.compare(newPassword, user.passwordHash)) {
      return res.status(400).json({ error: "Choose a password different from your current one" });
    }
    const weakness = await passwordWeakness(newPassword, user);
    if (weakness) return weakPassword(res, weakness);

    await prisma.user.update({
      where: { id: user.id },
      data: {
        passwordHash: await bcrypt.hash(newPassword, BCRYPT_ROUNDS),
        passwordChangedAt: new Date(),
        failedLoginCount: 0,
        lockedUntil: null,
      },
    });
    await revokeAllSessions(user.id, "password_changed", req.user.sid);
    await audit(user, "auth.password_changed", req);
    sendSecurityNotice(user, "Password changed", "Your Rooma password was just changed. Other devices have been signed out.").catch(
      () => {}
    );

    res.json({ message: "Password changed. You've been signed out on your other devices." });
  } catch (err) {
    next(err);
  }
}

const FORGOT_RESPONSE = {
  message: "If an account uses that email, we've sent a link to reset the password. Check your inbox.",
};

/**
 * POST /api/auth/forgot-password
 * Always gives the same answer, so it can't be used to find out which
 * emails have accounts. The email is sent in the background for the same
 * reason (equal response time).
 */
async function forgotPassword(req, res, next) {
  try {
    const email = normaliseEmail(req.body.email);
    const user = await prisma.user.findFirst({ where: { email: { equals: email, mode: "insensitive" } } });

    if (user && !user.isSuspended && user.email) {
      const token = newOpaqueToken();
      await prisma.passwordResetToken.updateMany({
        where: { userId: user.id, usedAt: null },
        data: { usedAt: new Date() },
      });
      await prisma.passwordResetToken.create({
        data: {
          userId: user.id,
          tokenHash: hashToken(token),
          expiresAt: new Date(Date.now() + PASSWORD_RESET_TTL),
          ipAddress: req.ip,
        },
      });
      const base = (process.env.FRONTEND_URL || "").replace(/\/$/, "");
      const resetUrl = `${base}/reset-password?token=${encodeURIComponent(token)}`;
      sendPasswordResetEmail(user, resetUrl).catch(() => {});
      await audit(user, "auth.password_reset_requested", req);
    }

    res.json(FORGOT_RESPONSE);
  } catch (err) {
    next(err);
  }
}

/**
 * POST /api/auth/reset-password
 * Single-use link. Signs the account out everywhere.
 */
async function resetPassword(req, res, next) {
  try {
    const { token, newPassword } = req.body;
    const record = await prisma.passwordResetToken.findUnique({
      where: { tokenHash: hashToken(token) },
      include: { user: true },
    });

    if (!record || record.usedAt || record.expiresAt < new Date() || record.user.isSuspended) {
      return res.status(400).json({ error: "This reset link is invalid or has expired. Request a new one." });
    }

    const { user } = record;
    const weakness = await passwordWeakness(newPassword, user);
    if (weakness) return weakPassword(res, weakness);

    await prisma.$transaction([
      prisma.user.update({
        where: { id: user.id },
        data: {
          passwordHash: await bcrypt.hash(newPassword, BCRYPT_ROUNDS),
          passwordChangedAt: new Date(),
          failedLoginCount: 0,
          lockedUntil: null,
        },
      }),
      prisma.passwordResetToken.updateMany({
        where: { userId: user.id, usedAt: null },
        data: { usedAt: new Date() },
      }),
    ]);
    await revokeAllSessions(user.id, "password_reset");
    await audit(user, "auth.password_reset", req);
    sendSecurityNotice(user, "Password reset", "Your Rooma password was reset and all devices were signed out.").catch(() => {});

    res.json({ message: "Password updated. You can now log in with your new password." });
  } catch (err) {
    next(err);
  }
}

/**
 * POST /api/auth/oauth
 * Body: { provider: "google" | "microsoft", idToken }
 *
 * Account matching: 1) an account already linked to this provider+subject;
 * 2) an existing account with the same email, but ONLY for Google with
 * email_verified === true (Microsoft's email claim can be set by any
 * tenant admin, so trusting it would let an attacker take over accounts);
 * 3) otherwise a new account.
 */
async function oauthLogin(req, res, next) {
  try {
    const { provider, idToken } = req.body;

    let payload;
    try {
      payload = await verifyOAuthIdToken(provider, idToken);
    } catch {
      return res.status(401).json({ error: `Could not verify sign-in with ${provider}` });
    }

    const email = normaliseEmail(payload.email || payload.preferred_username);
    const subject = payload.sub;
    if (!email || !EMAIL_PATTERN.test(email)) {
      return res.status(400).json({ error: "This account has no email address to sign in with" });
    }
    // The provider must say the email is verified. Microsoft only does
    // that through the optional "xms_edov" claim; without it, anyone with
    // their own Microsoft tenant could claim someone else's email address.
    const emailVerified = payload.email_verified === true || payload.email_verified === "true" || payload.xms_edov === true || payload.xms_edov === "1" || payload.xms_edov === 1;
    if (!emailVerified) {
      return res.status(403).json({ error: "Your email isn't verified with this provider yet" });
    }

    let user = await prisma.user.findFirst({ where: { oauthProvider: provider, oauthSubject: subject } });

    if (!user) {
      const existingByEmail = await prisma.user.findFirst({ where: { email: { equals: email, mode: "insensitive" } } });
      if (existingByEmail) {
        // Never attach a sign-in provider to an account that has a password:
        // its email was typed in at signup and never verified, so it may
        // belong to someone else who set the password first.
        const canLink = provider === "google" && emailVerified && !existingByEmail.oauthSubject && !existingByEmail.passwordHash;
        if (!canLink) {
          return res.status(409).json({
            error: "An account with this email already exists. Log in with your phone number and password instead.",
          });
        }
        user = await prisma.user.update({
          where: { id: existingByEmail.id },
          data: { oauthProvider: provider, oauthSubject: subject },
        });
        await audit(user, "auth.oauth_linked", req, { provider });
      }
    }

    if (!user) {
      user = await prisma.user.create({
        data: {
          fullName: (payload.name || email.split("@")[0]).slice(0, 100),
          email,
          role: "seeker",
          phoneVerified: true,
          emailVerifiedAt: new Date(),
          oauthProvider: provider,
          oauthSubject: subject,
        },
      });
    }

    if (user.role === "admin") {
      return res.status(403).json({ error: "Admins sign in from the admin page." });
    }
    if (user.isSuspended) {
      return res.status(403).json({ error: "This account has been suspended. Contact support for help." });
    }

    const issued = await createSession(user, req);
    await audit(user, "auth.login", req, { sessionId: issued.session.id, provider });
    notifyIfNewDevice(user, issued, req);
    sendSession(req, res, { user, ...issued });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  signup,
  adminSignup,
  adminGate,
  completeLogin,
  audit,
  resendCode,
  adminLogin,
  verifyOtp,
  login,
  refresh,
  logout,
  logoutAll,
  me,
  listSessions,
  deleteSession,
  changePassword,
  forgotPassword,
  resetPassword,
  oauthLogin,
};
