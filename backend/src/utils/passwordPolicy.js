const crypto = require("crypto");

// Short list of the passwords attackers try first. The breach check below
// covers the long tail when the server can reach it.
const COMMON = new Set([
  "password", "password1", "password123", "passw0rd", "p@ssw0rd", "p@ssword1", "qwerty123", "qwertyuiop",
  "welcome1", "welcome123", "letmein1", "admin123", "administrator", "iloveyou1", "abc12345", "abcd1234",
  "123456789", "1234567890", "rooma123", "rooma2026", "ghana123", "accra123", "changeme1", "football1",
]);

/**
 * Asks the Have I Been Pwned password service whether this password has
 * appeared in a data breach. Only the first 5 characters of its SHA-1 hash
 * leave the server (k-anonymity), never the password. If the service is
 * slow or unreachable we don't block the user.
 */
async function timesBreached(password) {
  if (process.env.PWNED_PASSWORD_CHECK === "off") return 0;
  const sha1 = crypto.createHash("sha1").update(password).digest("hex").toUpperCase();
  const prefix = sha1.slice(0, 5);
  const suffix = sha1.slice(5);
  try {
    const res = await fetch(`https://api.pwnedpasswords.com/range/${prefix}`, {
      headers: { "Add-Padding": "true", "User-Agent": "rooma-api" },
      signal: AbortSignal.timeout(2500),
    });
    if (!res.ok) return 0;
    const body = await res.text();
    for (const line of body.split("\n")) {
      const [hashSuffix, count] = line.trim().split(":");
      if (hashSuffix === suffix) return Number(count) || 0;
    }
    return 0;
  } catch {
    return 0;
  }
}

/**
 * Checks things the schema can't: personal details inside the password,
 * well-known passwords, and passwords found in breaches. Returns an error
 * message, or null when the password is acceptable.
 */
async function passwordWeakness(password, { fullName, phoneNumber, email } = {}) {
  const lower = password.toLowerCase();
  if (COMMON.has(lower)) return "That password is too common. Choose something harder to guess.";

  const personal = [
    phoneNumber,
    phoneNumber && phoneNumber.slice(1),
    email && email.split("@")[0],
    ...String(fullName || "").split(/\s+/),
  ]
    .filter((part) => part && part.length >= 4)
    .map((part) => part.toLowerCase());
  if (personal.some((part) => lower.includes(part))) {
    return "Don't use your name, phone number or email in your password.";
  }

  if ((await timesBreached(password)) > 0) {
    return "That password has appeared in a data breach elsewhere. Please choose a different one.";
  }
  return null;
}

module.exports = { passwordWeakness };
