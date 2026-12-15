const express = require("express");
const c = require("../controllers/auth.controller");
const validate = require("../middleware/validate");
const { requireAuth, requireCsrfHeader } = require("../middleware/auth");
const v = require("../validators/auth.validators");
const rl = require("../middleware/rateLimit");

const mfa = require("../controllers/mfa.controller");
const invites = require("../controllers/adminInvites.controller");

const router = express.Router();

router.post("/signup", rl.signupLimiter, validate(v.signupSchema), c.signup);
router.post("/admin-gate", rl.adminGateLimiter, validate(v.adminGateSchema), c.adminGate);
router.post("/admin-login", rl.loginLimiter, validate(v.adminLoginSchema), c.adminLogin);
router.post("/admin-invite/check", rl.otpLimiter, validate(v.adminInviteTokenSchema), invites.checkInvite);
router.post("/admin-invite/accept", rl.adminGateLimiter, validate(v.adminInviteAcceptSchema), invites.acceptInvite);
router.post("/admin-signup", rl.signupLimiter, validate(v.adminSignupSchema), c.adminSignup);
router.post("/verify-otp", rl.otpLimiter, validate(v.verifyOtpSchema), c.verifyOtp);
router.post("/resend-code", rl.otpLimiter, validate(v.resendCodeSchema), c.resendCode);
router.post("/login", rl.loginLimiter, validate(v.loginSchema), c.login);
router.post("/oauth", rl.loginLimiter, validate(v.oauthSchema), c.oauthLogin);

// Cookie-based: need the CSRF header.
router.post("/refresh", rl.refreshLimiter, requireCsrfHeader, c.refresh);
router.post("/logout", requireCsrfHeader, c.logout);

router.post("/logout-all", requireAuth, c.logoutAll);
router.get("/me", requireAuth, c.me);
router.get("/sessions", requireAuth, c.listSessions);
router.delete("/sessions/:id", requireAuth, c.deleteSession);
router.post("/change-password", rl.passwordLimiter, requireAuth, validate(v.changePasswordSchema), c.changePassword);
router.post("/forgot-password", rl.forgotPasswordLimiter, validate(v.forgotPasswordSchema), c.forgotPassword);
router.post("/reset-password", rl.passwordLimiter, validate(v.resetPasswordSchema), c.resetPassword);

// Second sign-in step (passkeys / authenticator app), finishing a login.
router.post("/mfa/login/passkey/options", rl.mfaLimiter, validate(v.mfaTokenSchema), mfa.loginPasskeyOptions);
router.post("/mfa/login/passkey", rl.mfaLimiter, validate(v.mfaPasskeyLoginSchema), mfa.loginPasskeyVerify);
router.post("/mfa/login/code", rl.mfaLimiter, validate(v.mfaCodeSchema), mfa.loginCode);

// Second sign-in step, managing it (signed in; password asked for again).
router.get("/mfa", requireAuth, mfa.status);
router.post("/mfa/passkey/options", rl.passwordLimiter, requireAuth, validate(v.passwordOnlySchema), mfa.passkeyRegisterOptions);
router.post("/mfa/passkey/register", rl.passwordLimiter, requireAuth, validate(v.passkeyRegisterSchema), mfa.passkeyRegisterVerify);
router.post("/mfa/passkey/:id/remove", rl.passwordLimiter, requireAuth, validate(v.passwordOnlySchema), mfa.removePasskey);
router.post("/mfa/totp/setup", rl.passwordLimiter, requireAuth, validate(v.passwordOnlySchema), mfa.totpSetup);
router.post("/mfa/totp/enable", rl.passwordLimiter, requireAuth, validate(v.totpEnableSchema), mfa.totpEnable);
router.post("/mfa/totp/disable", rl.passwordLimiter, requireAuth, validate(v.passwordOnlySchema), mfa.totpDisable);
router.post("/mfa/recovery", rl.passwordLimiter, requireAuth, validate(v.passwordOnlySchema), mfa.regenerateRecovery);

module.exports = router;
