const jwt = require("jsonwebtoken");
const { ACCESS_TOKEN_TTL, JWT_ISSUER, JWT_AUDIENCE } = require("../config/security");

const VERIFY_OPTIONS = { algorithms: ["HS256"], issuer: JWT_ISSUER, audience: JWT_AUDIENCE };

/**
 * Short-lived access token tied to one server-side session (sid). The
 * role inside is informational only: requireAuth always reloads the real
 * role from the database, so a demotion takes effect immediately.
 */
function signAccessToken(user, sessionId) {
  return jwt.sign(
    { id: user.id, role: user.role, phone_number: user.phoneNumber, sid: sessionId },
    process.env.JWT_SECRET,
    { algorithm: "HS256", expiresIn: ACCESS_TOKEN_TTL, issuer: JWT_ISSUER, audience: JWT_AUDIENCE }
  );
}

function verifyAccessToken(token) {
  return jwt.verify(token, process.env.JWT_SECRET, VERIFY_OPTIONS);
}

module.exports = { signAccessToken, verifyAccessToken };
