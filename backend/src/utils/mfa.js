// Helpers for the second sign-in step: authenticator-app codes (TOTP,
// RFC 6238), encrypted storage for the secret, one-time recovery codes and
// the short-lived signed tokens that carry a half-finished sign-in.
const crypto = require("crypto");
const jwt = require("jsonwebtoken");

const STEP_SECONDS = 30;
const DIGITS = 6;
const B32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

function base32Encode(buf) {
  let bits = 0;
  let value = 0;
  let out = "";
  for (const byte of buf) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += B32[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += B32[(value << (5 - bits)) & 31];
  return out;
}

function base32Decode(str) {
  let bits = 0;
  let value = 0;
  const out = [];
  for (const ch of str.replace(/=+$/, "").toUpperCase()) {
    const idx = B32.indexOf(ch);
    if (idx < 0) continue;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

function newTotpSecret() {
  return base32Encode(crypto.randomBytes(20));
}

function hotp(secretBase32, counter) {
  const buf = Buffer.alloc(8);
  buf.writeBigUInt64BE(BigInt(counter));
  const hmac = crypto.createHmac("sha1", base32Decode(secretBase32)).update(buf).digest();
  const offset = hmac[hmac.length - 1] & 0xf;
  const bin =
    ((hmac[offset] & 0x7f) << 24) | (hmac[offset + 1] << 16) | (hmac[offset + 2] << 8) | hmac[offset + 3];
  return String(bin % 10 ** DIGITS).padStart(DIGITS, "0");
}

/**
 * Checks a 6-digit code against the current 30-second step and one step
 * either side (phone clocks drift). Returns the matching step so the
 * caller can refuse to accept the same step twice, or null.
 */
function verifyTotp(secretBase32, code, now = Date.now()) {
  if (!/^\d{6}$/.test(String(code))) return null;
  const current = Math.floor(now / 1000 / STEP_SECONDS);
  for (const step of [current, current - 1, current + 1]) {
    const expected = hotp(secretBase32, step);
    if (crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(String(code)))) return step;
  }
  return null;
}

function otpauthUrl(secretBase32, accountName) {
  const label = encodeURIComponent(`Rooma:${accountName}`);
  return `otpauth://totp/${label}?secret=${secretBase32}&issuer=Rooma&algorithm=SHA1&digits=${DIGITS}&period=${STEP_SECONDS}`;
}

function encryptionKey() {
  const source = process.env.MFA_ENCRYPTION_KEY || process.env.JWT_SECRET || "";
  return crypto.createHash("sha256").update(`rooma-mfa-secret:${source}`).digest();
}

/** AES-256-GCM, so a copy of the database alone can't reveal anyone's code secret. */
function encryptSecret(plain) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", encryptionKey(), iv);
  const ct = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return ["v1", iv.toString("base64url"), cipher.getAuthTag().toString("base64url"), ct.toString("base64url")].join(".");
}

function decryptSecret(stored) {
  const [version, iv, tag, ct] = String(stored).split(".");
  if (version !== "v1") throw new Error("Unknown secret format");
  const decipher = crypto.createDecipheriv("aes-256-gcm", encryptionKey(), Buffer.from(iv, "base64url"));
  decipher.setAuthTag(Buffer.from(tag, "base64url"));
  return Buffer.concat([decipher.update(Buffer.from(ct, "base64url")), decipher.final()]).toString("utf8");
}

// No 0/O/1/I/L so a code read off a screen can't be mistyped.
const RECOVERY_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

function newRecoveryCodes(count = 8) {
  return Array.from({ length: count }, () => {
    const raw = Array.from({ length: 10 }, () => RECOVERY_ALPHABET[crypto.randomInt(RECOVERY_ALPHABET.length)]).join("");
    return `${raw.slice(0, 5)}-${raw.slice(5)}`;
  });
}

function normaliseRecovery(code) {
  return String(code).toUpperCase().replace(/[^A-Z0-9]/g, "");
}

function hashRecovery(code) {
  return crypto.createHash("sha256").update(normaliseRecovery(code)).digest("hex");
}

const MFA_AUDIENCE = "rooma-mfa";
const CHALLENGE_AUDIENCE = "rooma-webauthn";
const TOKEN_TTL = "5m";

/** Proof that the password step succeeded; only good for finishing the second step. */
function signMfaToken(userId) {
  return jwt.sign({ uid: userId }, process.env.JWT_SECRET, { algorithm: "HS256", expiresIn: TOKEN_TTL, audience: MFA_AUDIENCE });
}

function verifyMfaToken(token) {
  try {
    const p = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ["HS256"], audience: MFA_AUDIENCE });
    return p.uid || null;
  } catch {
    return null;
  }
}

/** Carries the WebAuthn challenge between "options" and "verify" without server-side storage. */
function signChallengeToken(userId, challenge, purpose) {
  return jwt.sign({ uid: userId, challenge, purpose }, process.env.JWT_SECRET, {
    algorithm: "HS256",
    expiresIn: TOKEN_TTL,
    audience: CHALLENGE_AUDIENCE,
  });
}

function verifyChallengeToken(token, userId, purpose) {
  try {
    const p = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ["HS256"], audience: CHALLENGE_AUDIENCE });
    if (p.uid !== userId || p.purpose !== purpose) return null;
    return p.challenge;
  } catch {
    return null;
  }
}

/**
 * The browser origin passkeys are tied to. Only an origin the API already
 * trusts (ALLOWED_ORIGINS) is accepted.
 */
function webauthnContext(req) {
  const origin = req.get("origin");
  const allowed = (process.env.ALLOWED_ORIGINS || "").split(",").map((o) => o.trim()).filter(Boolean);
  if (!origin || !allowed.includes(origin)) return null;
  try {
    return { origin, rpID: process.env.WEBAUTHN_RP_ID || new URL(origin).hostname };
  } catch {
    return null;
  }
}

function hasMfa(user, passkeyCount) {
  return Boolean(user.totpEnabledAt) || passkeyCount > 0;
}

module.exports = {
  newTotpSecret, verifyTotp, otpauthUrl, encryptSecret, decryptSecret,
  newRecoveryCodes, hashRecovery, normaliseRecovery,
  signMfaToken, verifyMfaToken, signChallengeToken, verifyChallengeToken,
  webauthnContext, hasMfa, base32Encode, hotp,
};
