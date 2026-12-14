const express = require("express");
const c = require("../controllers/auth.controller");
const validate = require("../middleware/validate");
const { requireAuth, requireCsrfHeader } = require("../middleware/auth");
const v = require("../validators/auth.validators");
const rl = require("../middleware/rateLimit");

const router = express.Router();

router.post("/signup", rl.signupLimiter, validate(v.signupSchema), c.signup);
router.post("/admin-gate", rl.adminGateLimiter, validate(v.adminGateSchema), c.adminGate);
router.post("/admin-login", rl.loginLimiter, validate(v.adminLoginSchema), c.adminLogin);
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

module.exports = router;
