// Second sign-in step for normal accounts: fingerprint / face ID (passkeys)
// or an authenticator-app code, with one-time recovery codes as a last resort.
const bcrypt = require("bcryptjs");
const prisma = require("../config/prisma");
const {
  generateRegistrationOptions,
  verifyRegistrationResponse,
  generateAuthenticationOptions,
  verifyAuthenticationResponse,
} = require("@simplewebauthn/server");
const mfa = require("../utils/mfa");
const { completeLogin, audit } = require("./auth.controller");
const { LOCKOUT } = require("../config/security");

const RP_NAME = "Rooma";

const toB64 = (u8) => Buffer.from(u8).toString("base64url");
const fromB64 = (s) => new Uint8Array(Buffer.from(s, "base64url"));

function minutesLeft(date) {
  return Math.max(1, Math.ceil((date.getTime() - Date.now()) / 60000));
}

/** Passwords are asked for again before anyone changes their second step. */
async function confirmPassword(user, password) {
  if (!user.passwordHash) return true; // Google/Microsoft accounts have no password to ask for
  if (!password) return false;
  return bcrypt.compare(password, user.passwordHash);
}

async function loadUser(req, res) {
  const user = await prisma.user.findUnique({ where: { id: req.user.id } });
  if (!user) {
    res.status(404).json({ error: "User not found" });
    return null;
  }
  return user;
}

/** Admins use fingerprint / face ID only; the authenticator app is for normal accounts. */
function rejectAdmin(user, res) {
  if (user.role !== "admin") return false;
  res.status(403).json({ error: "Admin accounts use fingerprint or face ID, not an authenticator app." });
  return true;
}

function wrongPassword(res) {
  return res.status(401).json({ error: "That password is not correct." });
}

/** Creates recovery codes the first time a second step is switched on. */
async function ensureRecoveryCodes(user) {
  if ((user.mfaRecoveryHashes || []).length > 0) return null;
  const codes = mfa.newRecoveryCodes();
  await prisma.user.update({ where: { id: user.id }, data: { mfaRecoveryHashes: codes.map(mfa.hashRecovery) } });
  return codes;
}

// ---------------------------------------------------------------- manage

/** GET /api/auth/mfa */
async function status(req, res, next) {
  try {
    const user = await prisma.user.findUnique({ where: { id: req.user.id } });
    if (!user) return res.status(404).json({ error: "User not found" });
    const passkeys = await prisma.webauthnCredential.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: "asc" },
      select: { id: true, deviceName: true, createdAt: true, lastUsedAt: true },
    });
    res.json({
      available: true,
      passkeyOnly: user.role === "admin",
      authenticatorApp: user.role !== "admin" && Boolean(user.totpEnabledAt),
      passkeys,
      recoveryCodesLeft: (user.mfaRecoveryHashes || []).length,
    });
  } catch (err) {
    next(err);
  }
}

/** POST /api/auth/mfa/passkey/options  { password } */
async function passkeyRegisterOptions(req, res, next) {
  try {
    const user = await loadUser(req, res);
    if (!user) return;
    if (!(await confirmPassword(user, req.body.password))) return wrongPassword(res);
    const ctx = mfa.webauthnContext(req);
    if (!ctx) return res.status(400).json({ error: "This website address can't be used for fingerprint or face ID sign-in." });

    const existing = await prisma.webauthnCredential.findMany({ where: { userId: user.id } });
    const options = await generateRegistrationOptions({
      rpName: RP_NAME,
      rpID: ctx.rpID,
      userName: user.email || user.phoneNumber || user.id,
      userDisplayName: user.fullName,
      userID: new TextEncoder().encode(user.id),
      attestationType: "none",
      excludeCredentials: existing.map((c) => ({
        id: c.credentialId,
        transports: c.transports ? c.transports.split(",") : undefined,
      })),
      authenticatorSelection: { authenticatorAttachment: "platform", residentKey: "preferred", userVerification: "required" },
    });
    res.json({ options, challengeToken: mfa.signChallengeToken(user.id, options.challenge, "register") });
  } catch (err) {
    next(err);
  }
}

/** POST /api/auth/mfa/passkey/register  { challengeToken, response, deviceName } */
async function passkeyRegisterVerify(req, res, next) {
  try {
    const user = await loadUser(req, res);
    if (!user) return;
    const ctx = mfa.webauthnContext(req);
    const challenge = mfa.verifyChallengeToken(req.body.challengeToken, user.id, "register");
    if (!ctx || !challenge) return res.status(400).json({ error: "That took too long. Please try again." });

    let verification;
    try {
      verification = await verifyRegistrationResponse({
        response: req.body.response,
        expectedChallenge: challenge,
        expectedOrigin: ctx.origin,
        expectedRPID: ctx.rpID,
        requireUserVerification: true,
      });
    } catch {
      return res.status(400).json({ error: "We couldn't confirm that fingerprint or face ID. Please try again." });
    }
    if (!verification.verified || !verification.registrationInfo) {
      return res.status(400).json({ error: "We couldn't confirm that fingerprint or face ID. Please try again." });
    }

    const cred = verification.registrationInfo.credential;
    const taken = await prisma.webauthnCredential.findUnique({ where: { credentialId: cred.id } });
    if (taken) return res.status(409).json({ error: "This device is already registered." });

    const saved = await prisma.webauthnCredential.create({
      data: {
        userId: user.id,
        credentialId: cred.id,
        publicKey: toB64(cred.publicKey),
        counter: cred.counter || 0,
        transports: (cred.transports || []).join(",") || null,
        deviceName: (req.body.deviceName || "This device").slice(0, 60),
      },
    });
    await audit(user, "auth.passkey_added", req, { credentialId: saved.id });
    const recoveryCodes = await ensureRecoveryCodes(user);
    res.status(201).json({ id: saved.id, recoveryCodes });
  } catch (err) {
    next(err);
  }
}

/** POST /api/auth/mfa/passkey/:id/remove  { password } */
async function removePasskey(req, res, next) {
  try {
    const user = await loadUser(req, res);
    if (!user) return;
    if (!(await confirmPassword(user, req.body?.password))) return wrongPassword(res);
    const result = await prisma.webauthnCredential.deleteMany({ where: { id: req.params.id, userId: user.id } });
    if (result.count === 0) return res.status(404).json({ error: "Passkey not found" });
    await audit(user, "auth.passkey_removed", req, { credentialId: req.params.id });
    res.json({ message: "Removed" });
  } catch (err) {
    next(err);
  }
}

/** POST /api/auth/mfa/totp/setup  { password } */
async function totpSetup(req, res, next) {
  try {
    const user = await loadUser(req, res);
    if (!user) return;
    if (rejectAdmin(user, res)) return;
    if (user.totpEnabledAt) return res.status(409).json({ error: "The authenticator app is already on. Turn it off first to set it up again." });
    if (!(await confirmPassword(user, req.body.password))) return wrongPassword(res);
    const secret = mfa.newTotpSecret();
    await prisma.user.update({ where: { id: user.id }, data: { totpSecretEnc: mfa.encryptSecret(secret), totpLastStep: null } });
    res.json({ secret, otpauthUrl: mfa.otpauthUrl(secret, user.email || user.phoneNumber || user.fullName) });
  } catch (err) {
    next(err);
  }
}

/** POST /api/auth/mfa/totp/enable  { code } */
async function totpEnable(req, res, next) {
  try {
    const user = await loadUser(req, res);
    if (!user) return;
    if (rejectAdmin(user, res)) return;
    if (user.totpEnabledAt || !user.totpSecretEnc) return res.status(409).json({ error: "Start the setup again." });
    const step = mfa.verifyTotp(mfa.decryptSecret(user.totpSecretEnc), req.body.code);
    if (step === null) return res.status(400).json({ error: "That code isn't right. Check the code in your app and try again." });
    await prisma.user.update({ where: { id: user.id }, data: { totpEnabledAt: new Date(), totpLastStep: step } });
    await audit(user, "auth.totp_enabled", req);
    const recoveryCodes = await ensureRecoveryCodes(user);
    res.json({ message: "Authenticator app is on.", recoveryCodes });
  } catch (err) {
    next(err);
  }
}

/** POST /api/auth/mfa/totp/disable  { password } */
async function totpDisable(req, res, next) {
  try {
    const user = await loadUser(req, res);
    if (!user) return;
    if (!(await confirmPassword(user, req.body.password))) return wrongPassword(res);
    await prisma.user.update({ where: { id: user.id }, data: { totpSecretEnc: null, totpEnabledAt: null, totpLastStep: null } });
    const remaining = await prisma.webauthnCredential.count({ where: { userId: user.id } });
    if (remaining === 0) await prisma.user.update({ where: { id: user.id }, data: { mfaRecoveryHashes: [] } });
    await audit(user, "auth.totp_disabled", req);
    res.json({ message: "Authenticator app is off." });
  } catch (err) {
    next(err);
  }
}

/** POST /api/auth/mfa/recovery  { password } — replaces every unused code. */
async function regenerateRecovery(req, res, next) {
  try {
    const user = await loadUser(req, res);
    if (!user) return;
    const passkeys = await prisma.webauthnCredential.count({ where: { userId: user.id } });
    if (!mfa.hasMfa(user, passkeys)) return res.status(409).json({ error: "Turn on a second step first." });
    if (!(await confirmPassword(user, req.body.password))) return wrongPassword(res);
    const codes = mfa.newRecoveryCodes();
    await prisma.user.update({ where: { id: user.id }, data: { mfaRecoveryHashes: codes.map(mfa.hashRecovery) } });
    await audit(user, "auth.recovery_codes_regenerated", req);
    res.json({ recoveryCodes: codes });
  } catch (err) {
    next(err);
  }
}

// ----------------------------------------------------------- finish login

/** Looks up the half-signed-in user, or answers with an error. */
async function pendingUser(req, res) {
  const userId = mfa.verifyMfaToken(req.body.mfaToken);
  if (!userId) {
    res.status(401).json({ error: "Your sign-in timed out. Please log in again.", code: "MFA_EXPIRED" });
    return null;
  }
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user || user.isSuspended) {
    res.status(401).json({ error: "Your sign-in timed out. Please log in again.", code: "MFA_EXPIRED" });
    return null;
  }
  if (user.lockedUntil && user.lockedUntil > new Date()) {
    res.status(429).json({ error: `Too many wrong tries. This account is locked for ${minutesLeft(user.lockedUntil)} more minute(s).` });
    return null;
  }
  return user;
}

/** Wrong second-step tries count toward the same lockout as wrong passwords. */
async function secondStepFailed(user, req, res, message) {
  const failures = (user.failedLoginCount ?? 0) + 1;
  const lock = failures >= LOCKOUT.maxFailures;
  await prisma.user.update({
    where: { id: user.id },
    data: lock
      ? { failedLoginCount: 0, lockedUntil: new Date(Date.now() + LOCKOUT.duration) }
      : { failedLoginCount: failures },
  });
  await audit(user, lock ? "auth.account_locked" : "auth.mfa_failed", req, { failures });
  return res.status(401).json({ error: message });
}

/** POST /api/auth/mfa/login/passkey/options  { mfaToken } */
async function loginPasskeyOptions(req, res, next) {
  try {
    const user = await pendingUser(req, res);
    if (!user) return;
    const ctx = mfa.webauthnContext(req);
    if (!ctx) return res.status(400).json({ error: "This website address can't be used for fingerprint or face ID sign-in." });
    const creds = await prisma.webauthnCredential.findMany({ where: { userId: user.id } });
    if (creds.length === 0) return res.status(400).json({ error: "No fingerprint or face ID is set up on this account." });
    const options = await generateAuthenticationOptions({
      rpID: ctx.rpID,
      userVerification: "required",
      allowCredentials: creds.map((c) => ({ id: c.credentialId, transports: c.transports ? c.transports.split(",") : undefined })),
    });
    res.json({ options, challengeToken: mfa.signChallengeToken(user.id, options.challenge, "login") });
  } catch (err) {
    next(err);
  }
}

/** POST /api/auth/mfa/login/passkey  { mfaToken, challengeToken, response } */
async function loginPasskeyVerify(req, res, next) {
  try {
    const user = await pendingUser(req, res);
    if (!user) return;
    const ctx = mfa.webauthnContext(req);
    const challenge = mfa.verifyChallengeToken(req.body.challengeToken, user.id, "login");
    if (!ctx || !challenge) return res.status(400).json({ error: "That took too long. Please try again." });

    const cred = await prisma.webauthnCredential.findFirst({
      where: { userId: user.id, credentialId: String(req.body.response?.id || "") },
    });
    if (!cred) return secondStepFailed(user, req, res, "That fingerprint or face ID isn't registered on this account.");

    let verification;
    try {
      verification = await verifyAuthenticationResponse({
        response: req.body.response,
        expectedChallenge: challenge,
        expectedOrigin: ctx.origin,
        expectedRPID: ctx.rpID,
        requireUserVerification: true,
        credential: {
          id: cred.credentialId,
          publicKey: fromB64(cred.publicKey),
          counter: cred.counter,
          transports: cred.transports ? cred.transports.split(",") : undefined,
        },
      });
    } catch {
      return secondStepFailed(user, req, res, "We couldn't confirm your fingerprint or face ID. Try again or use a code.");
    }
    if (!verification.verified) {
      return secondStepFailed(user, req, res, "We couldn't confirm your fingerprint or face ID. Try again or use a code.");
    }

    await prisma.webauthnCredential.update({
      where: { id: cred.id },
      data: { counter: verification.authenticationInfo.newCounter, lastUsedAt: new Date() },
    });
    await completeLogin(user, req, res);
  } catch (err) {
    next(err);
  }
}

/** POST /api/auth/mfa/login/code  { mfaToken, code } — authenticator code or recovery code. */
async function loginCode(req, res, next) {
  try {
    const user = await pendingUser(req, res);
    if (!user) return;
    const raw = String(req.body.code).trim();

    // Six digits: authenticator app.
    if (/^\d{6}$/.test(raw)) {
      if (!user.totpEnabledAt || !user.totpSecretEnc) {
        return secondStepFailed(user, req, res, "That code isn't right. Check the code in your app and try again.");
      }
      const step = mfa.verifyTotp(mfa.decryptSecret(user.totpSecretEnc), raw);
      // A step can only be used once, so a code spotted over a shoulder is useless.
      if (step === null || (user.totpLastStep !== null && user.totpLastStep !== undefined && step <= user.totpLastStep)) {
        return secondStepFailed(user, req, res, "That code isn't right. Check the code in your app and try again.");
      }
      await prisma.user.update({ where: { id: user.id }, data: { totpLastStep: step } });
      return completeLogin(user, req, res);
    }

    // Otherwise: a one-time recovery code.
    const hash = mfa.hashRecovery(raw);
    const hashes = user.mfaRecoveryHashes || [];
    if (!hashes.includes(hash)) {
      return secondStepFailed(user, req, res, "That code isn't right. Check it and try again.");
    }
    await prisma.user.update({ where: { id: user.id }, data: { mfaRecoveryHashes: hashes.filter((h) => h !== hash) } });
    await audit(user, "auth.recovery_code_used", req, { left: hashes.length - 1 });
    return completeLogin(user, req, res);
  } catch (err) {
    next(err);
  }
}

module.exports = {
  status, passkeyRegisterOptions, passkeyRegisterVerify, removePasskey,
  totpSetup, totpEnable, totpDisable, regenerateRecovery,
  loginPasskeyOptions, loginPasskeyVerify, loginCode,
};
