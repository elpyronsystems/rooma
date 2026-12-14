const crypto = require("crypto");
const { OTP } = require("../config/security");

/** A random code from the safe alphabet (rejection sampling, no bias). */
function generateCode() {
  const { alphabet, length } = OTP;
  const limit = 256 - (256 % alphabet.length);
  let out = "";
  while (out.length < length) {
    for (const byte of crypto.randomBytes(length * 2)) {
      if (byte < limit && out.length < length) out += alphabet[byte % alphabet.length];
    }
  }
  return out;
}

/** What the person typed, tidied: upper case, no spaces or dashes. */
function normaliseCode(input) {
  return String(input || "").toUpperCase().replace(/[\s-]/g, "");
}

/**
 * Codes are stored as a keyed hash, never as text, so reading the database
 * does not reveal a valid code.
 */
function hashCode(input) {
  return crypto.createHmac("sha256", process.env.JWT_SECRET).update(`otp:${normaliseCode(input)}`).digest("hex");
}

function codesMatch(input, storedHash) {
  const a = Buffer.from(hashCode(input), "hex");
  const b = Buffer.from(String(storedHash), "hex");
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

module.exports = { generateCode, normaliseCode, hashCode, codesMatch };
