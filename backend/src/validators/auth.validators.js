const { z } = require("zod");

// Ghana phone numbers: 10 digits, e.g. 0244000000.
const phoneRegex = /^0\d{9}$/;

// At least 10 characters with upper and lower case letters, a number and
// a symbol. Capped at 128 so a huge "password" can't be used to burn
// server CPU on hashing. auth.controller.js also rejects common, personal
// and breached passwords.
const passwordSchema = z
  .string()
  .min(10, "Password must be at least 10 characters")
  .max(128, "Password must be at most 128 characters")
  .regex(/[a-z]/, "Password must contain a lowercase letter")
  .regex(/[A-Z]/, "Password must contain an uppercase letter")
  .regex(/\d/, "Password must contain a number")
  .regex(/[^A-Za-z0-9]/, "Password must contain a symbol (for example ! @ # ?)");

const optionalEmail = z.string().trim().toLowerCase().email().max(254).optional().or(z.literal(""));

const requiredEmail = z.string().trim().toLowerCase().email("Enter a valid email address").max(254);

const signupSchema = z.object({
  fullName: z.string().trim().min(2, "fullName must be at least 2 characters").max(100),
  phoneNumber: z.string().regex(phoneRegex, "phoneNumber must be a valid 10-digit Ghana number (e.g. 0244000000)"),
  email: requiredEmail,
  password: passwordSchema,
  role: z.enum(["seeker", "landlord", "agent", "hotel_manager", "institution", "real_estate", "tourism_operator"]).optional(),
});

// Separate from the regular signup schema on purpose: role is never a
// client-supplied field here.
const adminSignupSchema = z.object({
  fullName: z.string().trim().min(2, "fullName must be at least 2 characters").max(100),
  phoneNumber: z.string().regex(phoneRegex, "phoneNumber must be a valid 10-digit Ghana number (e.g. 0244000000)"),
  email: requiredEmail,
  password: passwordSchema,
  gateToken: z.string().min(1, "gateToken is required").max(2000),
});

const adminGateSchema = z.object({
  accessCode: z.string().min(1, "Enter the admin access code").max(200),
});

const adminInviteTokenSchema = z.object({
  token: z.string().min(20, "This invite link is incomplete").max(200),
});

const adminInviteAcceptSchema = z.object({
  token: z.string().min(20, "This invite link is incomplete").max(200),
  accessCode: z.string().min(1, "Enter the admin access code").max(200),
  password: passwordSchema,
});

const verifyOtpSchema = z.object({
  userId: z.string().uuid("userId must be a valid UUID"),
  code: z.string().trim().min(5, "Enter the code from your email").max(20),
});

const loginSchema = z.object({
  identifier: z.string().trim().min(1, "Enter your phone number, email, or full name").max(254),
  password: z.string().min(1, "password is required").max(128),
});

const resendCodeSchema = z.object({ userId: z.string().uuid() });

const adminLoginSchema = loginSchema.extend({ gateToken: z.string().min(1).max(2000) });

const oauthSchema = z.object({
  provider: z.enum(["google", "microsoft"]),
  idToken: z.string().min(1, "idToken is required").max(10000),
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, "Enter your current password").max(128),
  newPassword: passwordSchema,
});

const forgotPasswordSchema = z.object({
  email: z.string().trim().toLowerCase().email("Enter a valid email").max(254),
});

const resetPasswordSchema = z.object({
  token: z.string().min(20).max(200),
  newPassword: passwordSchema,
});

const passwordOnlySchema = z.object({ password: z.string().max(200).optional() });
const mfaTokenSchema = z.object({ mfaToken: z.string().min(1).max(2000) });
const mfaCodeSchema = z.object({ mfaToken: z.string().min(1).max(2000), code: z.string().trim().min(6).max(20) });
const mfaPasskeyLoginSchema = z.object({
  mfaToken: z.string().min(1).max(2000),
  challengeToken: z.string().min(1).max(2000),
  response: z.object({ id: z.string().min(1).max(1024) }).passthrough(),
});
const passkeyRegisterSchema = z.object({
  challengeToken: z.string().min(1).max(2000),
  response: z.object({ id: z.string().min(1).max(1024) }).passthrough(),
  deviceName: z.string().trim().max(60).optional(),
});
const totpEnableSchema = z.object({ code: z.string().trim().regex(/^\d{6}$/, "Enter the 6-digit code from your app") });

module.exports = {
  passwordOnlySchema, mfaTokenSchema, mfaCodeSchema, mfaPasskeyLoginSchema, passkeyRegisterSchema, totpEnableSchema,
  passwordSchema,
  signupSchema,
  adminSignupSchema,
  adminInviteTokenSchema,
  adminInviteAcceptSchema,
  adminGateSchema,
  adminLoginSchema,
  resendCodeSchema,
  verifyOtpSchema,
  loginSchema,
  oauthSchema,
  changePasswordSchema,
  forgotPasswordSchema,
  resetPasswordSchema,
};
