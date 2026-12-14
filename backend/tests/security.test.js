const request = require("supertest");
const bcrypt = require("bcryptjs");
const prisma = require("../src/config/prisma");
const app = require("../src/app");
const { signAccessToken } = require("../src/utils/jwt");
const { hashToken } = require("../src/utils/sessions");

jest.mock("@prisma/client", () => ({ Prisma: { TransactionIsolationLevel: { Serializable: "Serializable" } } }));
jest.mock("../src/utils/oauth", () => ({ verifyOAuthIdToken: jest.fn() }));
jest.mock("../src/utils/email", () => {
  const sendEmail = jest.fn().mockResolvedValue({ sent: true });
  return { sendEmail, sendOtpEmail: jest.fn((to, name, code) => sendEmail({ to, text: `Hi ${name}, your Rooma verification code is ${code}.` })) };
});
const { verifyOAuthIdToken } = require("../src/utils/oauth");

const now = Date.now();
const USER = { id: "11111111-1111-4111-8111-111111111111", role: "seeker", phoneNumber: "0244000000", fullName: "Ama", email: "ama@example.com" };

function activeSession(overrides = {}) {
  return {
    id: "sess-1",
    revokedAt: null,
    expiresAt: new Date(now + 86400000),
    lastUsedAt: new Date(now),
    createdAt: new Date(now - 3600000),
    reauthAt: null,
    deviceKey: "web:chrome:windows",
    user: { id: USER.id, role: "seeker", phoneNumber: USER.phoneNumber, isSuspended: false },
    ...overrides,
  };
}

const UA_WINDOWS_CHROME = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";
const UA_LINUX_FIREFOX = "Mozilla/5.0 (X11; Linux x86_64; rv:133.0) Gecko/20100101 Firefox/133.0";

// Every request in these tests comes from the same Windows/Chrome browser
// unless a test says otherwise.
const realRequest = request;
// eslint-disable-next-line no-func-assign
function withUa(agent) {
  for (const m of ["get", "post", "patch", "delete"]) {
    const orig = agent[m].bind(agent);
    agent[m] = (...args) => orig(...args).set("User-Agent", UA_WINDOWS_CHROME);
  }
  return agent;
}

beforeEach(() => {
  jest.clearAllMocks();
  prisma.session.updateMany.mockResolvedValue({ count: 1 });
  prisma.auditLog.create.mockResolvedValue({});
});

describe("security headers", () => {
  it("sets strict headers and hides the framework", async () => {
    const res = await withUa(realRequest(app)).get("/api/does-not-exist");
    expect(res.headers["x-powered-by"]).toBeUndefined();
    expect(res.headers["content-security-policy"]).toContain("default-src 'none'");
    expect(res.headers["strict-transport-security"]).toContain("max-age=31536000");
    expect(res.headers["x-content-type-options"]).toBe("nosniff");
    expect(res.headers["cache-control"]).toBe("no-store");
    expect(res.headers["x-request-id"]).toBeTruthy();
  });

  it("rejects malformed JSON with a 400 instead of a 500", async () => {
    const res = await withUa(realRequest(app)).post("/api/auth/login").set("Content-Type", "application/json").send("{bad");
    expect(res.status).toBe(400);
  });
});

describe("requireAuth checks the server-side session", () => {
  const token = signAccessToken(USER, "sess-1");

  it("rejects a token signed without a session id", async () => {
    const jwt = require("jsonwebtoken");
    const legacy = jwt.sign({ id: USER.id, role: "seeker" }, process.env.JWT_SECRET, { issuer: "rooma-api", audience: "rooma" });
    const res = await withUa(realRequest(app)).get("/api/auth/me").set("Authorization", `Bearer ${legacy}`);
    expect(res.status).toBe(401);
  });

  it("rejects a token signed with the wrong algorithm/secret", async () => {
    const jwt = require("jsonwebtoken");
    const forged = jwt.sign({ id: USER.id, role: "admin", sid: "sess-1" }, "wrong-secret", { issuer: "rooma-api", audience: "rooma" });
    const res = await withUa(realRequest(app)).get("/api/auth/me").set("Authorization", `Bearer ${forged}`);
    expect(res.status).toBe(401);
  });

  it("rejects a token whose session was logged out", async () => {
    prisma.session.findUnique.mockResolvedValue(activeSession({ revokedAt: new Date() }));
    const res = await withUa(realRequest(app)).get("/api/auth/me").set("Authorization", `Bearer ${token}`);
    expect(res.status).toBe(401);
  });

  it("rejects a session idle for longer than the policy allows", async () => {
    prisma.session.findUnique.mockResolvedValue(activeSession({ lastUsedAt: new Date(now - 8 * 86400000) }));
    const res = await withUa(realRequest(app)).get("/api/auth/me").set("Authorization", `Bearer ${token}`);
    expect(res.status).toBe(401);
  });

  it("blocks a suspended user immediately", async () => {
    prisma.session.findUnique.mockResolvedValue(activeSession({ user: { ...activeSession().user, isSuspended: true } }));
    const res = await withUa(realRequest(app)).get("/api/auth/me").set("Authorization", `Bearer ${token}`);
    expect(res.status).toBe(403);
  });

  it("uses the role from the database, not the token", async () => {
    const adminToken = signAccessToken({ ...USER, role: "admin" }, "sess-1");
    prisma.session.findUnique.mockResolvedValue(activeSession());
    const res = await withUa(realRequest(app)).get("/api/admin/users").set("Authorization", `Bearer ${adminToken}`);
    expect(res.status).toBe(403);
  });

  it("accepts a live session", async () => {
    prisma.session.findUnique.mockResolvedValue(activeSession());
    prisma.user.findUnique.mockResolvedValue({ ...USER, passwordHash: "x" });
    const res = await withUa(realRequest(app)).get("/api/auth/me").set("Authorization", `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.passwordHash).toBeUndefined();
  });
});

describe("refresh token handling", () => {
  it("requires the CSRF header", async () => {
    const res = await withUa(realRequest(app)).post("/api/auth/refresh").set("Cookie", "rooma_rt=abc");
    expect(res.status).toBe(403);
  });

  it("rotates the token and sets a hardened cookie", async () => {
    prisma.session.findUnique.mockResolvedValueOnce({
      ...activeSession(),
      userId: USER.id,
      user: { ...USER, isSuspended: false },
    });
    const res = await withUa(realRequest(app))
      .post("/api/auth/refresh")
      .set("X-Requested-With", "rooma")
      .set("Cookie", "rooma_rt=old-token");
    expect(res.status).toBe(200);
    expect(res.body.accessToken).toBeTruthy();
    expect(res.body.refreshToken).toBeUndefined();
    const cookie = res.headers["set-cookie"][0];
    expect(cookie).toMatch(/rooma_rt=/);
    expect(cookie).toMatch(/HttpOnly/);
    expect(cookie).toMatch(/SameSite=Strict/);
    expect(cookie).toMatch(/Path=\/api\/auth/);
    expect(cookie).not.toContain("old-token");
  });

  it("kills the session when an already-rotated token is replayed", async () => {
    prisma.session.findUnique
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ id: "sess-1", userId: USER.id, rotatedAt: new Date(now - 5 * 60000) });
    const res = await withUa(realRequest(app))
      .post("/api/auth/refresh")
      .set("X-Requested-With", "rooma")
      .set("Cookie", "rooma_rt=stolen-old-token");
    expect(res.status).toBe(401);
    expect(prisma.session.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: expect.objectContaining({ id: "sess-1" }), data: expect.objectContaining({ revokeReason: "refresh_token_reuse" }) })
    );
  });

  it("gives the mobile app its token in the body", async () => {
    prisma.session.findUnique.mockResolvedValueOnce({ ...activeSession({ deviceKey: "mobile:chrome:windows" }), userId: USER.id, user: { ...USER, isSuspended: false } });
    const res = await withUa(realRequest(app)).post("/api/auth/refresh").set("X-Rooma-Client", "mobile").send({ refreshToken: "t" });
    expect(res.status).toBe(200);
    expect(res.body.refreshToken).toBeTruthy();
    expect(prisma.session.findUnique).toHaveBeenCalledWith(expect.objectContaining({ where: { tokenHash: hashToken("t") } }));
  });

  it("logout revokes the session and clears the cookie", async () => {
    prisma.session.findUnique.mockResolvedValueOnce({ id: "sess-1" });
    const res = await withUa(realRequest(app)).post("/api/auth/logout").set("X-Requested-With", "rooma").set("Cookie", "rooma_rt=tok");
    expect(res.status).toBe(204);
    expect(res.headers["set-cookie"][0]).toMatch(/rooma_rt=;/);
    expect(prisma.session.updateMany).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ revokeReason: "logout" }) }));
  });
});

describe("login protections", () => {
  let hash;
  beforeAll(async () => {
    hash = await bcrypt.hash("Correct#Horse9", 4);
  });

  it("locks the account after 5 wrong passwords", async () => {
    prisma.user.findUnique.mockResolvedValue({ ...USER, passwordHash: hash, phoneVerified: true, failedLoginCount: 4 });
    const res = await withUa(realRequest(app)).post("/api/auth/login").send({ identifier: "0244000000", password: "Wrong1234" });
    expect(res.status).toBe(401);
    expect(prisma.user.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ lockedUntil: expect.any(Date) }) })
    );
  });

  it("refuses a locked account even with the right password", async () => {
    prisma.user.findUnique.mockResolvedValue({ ...USER, passwordHash: hash, phoneVerified: true, lockedUntil: new Date(now + 600000) });
    const res = await withUa(realRequest(app)).post("/api/auth/login").send({ identifier: "0244000000", password: "Correct#Horse9" });
    expect(res.status).toBe(429);
  });

  it("creates a server-side session on success", async () => {
    prisma.user.findUnique.mockResolvedValue({ ...USER, passwordHash: hash, phoneVerified: true, isSuspended: false });
    prisma.session.create.mockResolvedValue({ id: "sess-9", expiresAt: new Date(now + 86400000) });
    const res = await withUa(realRequest(app)).post("/api/auth/login").send({ identifier: "0244000000", password: "Correct#Horse9" });
    expect(res.status).toBe(200);
    expect(res.body.refreshToken).toBeUndefined();
    expect(res.headers["set-cookie"][0]).toMatch(/HttpOnly/);
    const stored = prisma.session.create.mock.calls[0][0].data.tokenHash;
    expect(stored).toMatch(/^[a-f0-9]{64}$/);
  });

  it("rejects weak passwords at signup", async () => {
    const res = await withUa(realRequest(app))
      .post("/api/auth/signup")
      .send({ fullName: "Ama", phoneNumber: "0244000001", password: "passwordonly" });
    expect(res.status).toBe(400);
  });

  it("keeps admin self-signup switched off by default", async () => {
    const res = await withUa(realRequest(app)).post("/api/auth/admin-signup").send({
      fullName: "Eve",
      phoneNumber: "0244000002",
      email: "eve@example.com",
      password: "Str0ng!Passphrase",
      gateToken: "not-a-real-token",
    });
    expect(res.status).toBe(403);
    expect(prisma.user.create).not.toHaveBeenCalled();
  });
});

describe("Admin access-code gate", () => {
  const CODE = "a-long-random-admin-code-123";
  const body = { identifier: "0244000000", password: "Correct#Horse9" };
  let savedCode;
  beforeEach(() => { savedCode = process.env.ADMIN_ACCESS_CODE; process.env.ADMIN_ACCESS_CODE = CODE; });
  afterEach(() => { process.env.ADMIN_ACCESS_CODE = savedCode; });

  let n = 0;
  // Each call comes from its own IP so the per-IP limit doesn't trip across tests.
  const gate = (accessCode) => withUa(realRequest(app)).post("/api/auth/admin-gate").set("X-Forwarded-For", `198.51.100.${++n}`).send({ accessCode });

  it("rejects a wrong code and accepts the right one", async () => {
    expect((await gate("wrong-code")).status).toBe(403);
    const ok = await gate(CODE);
    expect(ok.status).toBe(200);
    expect(typeof ok.body.gateToken).toBe("string");
  });

  it("refuses admin login without a valid gate pass", async () => {
    const res = await withUa(realRequest(app)).post("/api/auth/admin-login").send({ ...body, gateToken: "nope" });
    expect(res.status).toBe(403);
    expect(prisma.user.findUnique).not.toHaveBeenCalled();
  });

  it("lets an admin in through the gate, but not from the normal login page", async () => {
    const hash = await bcrypt.hash("Correct#Horse9", 4);
    const admin = { ...USER, role: "admin", passwordHash: hash, phoneVerified: true, isSuspended: false };
    prisma.user.findUnique.mockResolvedValue(admin);
    prisma.session.create.mockResolvedValue({ id: "sess-a", expiresAt: new Date(now + 1800000) });

    const normal = await withUa(realRequest(app)).post("/api/auth/login").send(body);
    expect(normal.status).toBe(403);

    const { gateToken } = (await gate(CODE)).body;
    const viaGate = await withUa(realRequest(app)).post("/api/auth/admin-login").send({ ...body, gateToken });
    expect(viaGate.status).toBe(200);
  });

  it("does not admit a non-admin through the gate", async () => {
    const hash = await bcrypt.hash("Correct#Horse9", 4);
    prisma.user.findUnique.mockResolvedValue({ ...USER, role: "seeker", passwordHash: hash, phoneVerified: true, isSuspended: false });
    const { gateToken } = (await gate(CODE)).body;
    const res = await withUa(realRequest(app)).post("/api/auth/admin-login").send({ ...body, gateToken });
    expect(res.status).toBe(401);
  });
});

describe("signup codes (email)", () => {
  const { hashCode, generateCode } = require("../src/utils/otp");
  const row = (over = {}) => ({ id: "v1", code: hashCode("K7M2QX9P"), createdAt: new Date(now - 120000), expiresAt: new Date(now + 60000), ...over });

  it("stores only a hash and emails the plain code", async () => {
    const { sendEmail } = require("../src/utils/email");
    prisma.user.findUnique.mockResolvedValue(null);
    prisma.user.findFirst.mockResolvedValue(null);
    prisma.user.create.mockResolvedValue({ id: USER.id, fullName: "Ama Mensah", email: "ama@example.com" });
    const res = await withUa(realRequest(app)).post("/api/auth/signup").send({
      fullName: "Ama Mensah", phoneNumber: "0244000009", email: "ama@example.com", password: "Str0ng!Passphrase",
    });
    expect(res.status).toBe(201);
    const stored = prisma.smsVerification.create.mock.calls[0][0].data.code;
    expect(stored).toMatch(/^[a-f0-9]{64}$/);
    const mailed = sendEmail.mock.calls[0][0];
    const code = (mailed.text.match(/code is ([A-Z0-9]+)\./) || [])[1];
    expect(code).toHaveLength(8);
    expect(hashCode(code)).toBe(stored);
  });

  it("requires an email address to sign up", async () => {
    const res = await withUa(realRequest(app)).post("/api/auth/signup").send({
      fullName: "Ama Mensah", phoneNumber: "0244000009", password: "Str0ng!Passphrase",
    });
    expect(res.status).toBe(400);
  });

  it("codes are 8 characters from the safe alphabet", () => {
    for (let i = 0; i < 200; i++) expect(generateCode()).toMatch(/^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{8}$/);
  });

  it("accepts the right code, typed in any case or with spaces", async () => {
    prisma.smsVerification.findFirst.mockResolvedValue(row());
    prisma.smsVerification.updateMany.mockResolvedValue({ count: 1 });
    prisma.$transaction.mockResolvedValue([]);
    const res = await withUa(realRequest(app)).post("/api/auth/verify-otp").send({ userId: USER.id, code: " k7m2 qx9p " });
    expect(res.status).toBe(200);
    expect(prisma.user.update).toHaveBeenCalledWith(expect.objectContaining({ data: { emailVerifiedAt: expect.any(Date) } }));
  });

  it("stops accepting guesses after 5 wrong attempts", async () => {
    prisma.smsVerification.findFirst.mockResolvedValue(row());
    prisma.smsVerification.updateMany.mockResolvedValue({ count: 0 }); // attempts already at the limit
    const res = await withUa(realRequest(app)).post("/api/auth/verify-otp").send({ userId: USER.id, code: "K7M2QX9P" });
    expect(res.status).toBe(400);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it("counts the attempt before it checks the code, and rejects a wrong one", async () => {
    prisma.smsVerification.findFirst.mockResolvedValue(row());
    prisma.smsVerification.updateMany.mockResolvedValue({ count: 1 });
    const res = await withUa(realRequest(app)).post("/api/auth/verify-otp").send({ userId: USER.id, code: "AAAAAAAA" });
    expect(res.status).toBe(400);
    expect(prisma.smsVerification.updateMany).toHaveBeenCalledWith(expect.objectContaining({ data: { attempts: { increment: 1 } } }));
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it("will not use an expired code", async () => {
    prisma.smsVerification.findFirst.mockResolvedValue(null); // the query only returns unexpired codes
    const res = await withUa(realRequest(app)).post("/api/auth/verify-otp").send({ userId: USER.id, code: "K7M2QX9P" });
    expect(res.status).toBe(400);
    expect(prisma.smsVerification.findFirst.mock.calls[0][0].where.expiresAt).toBeDefined();
  });

  it("resend: answers the same for unknown accounts, and sends nothing", async () => {
    const { sendEmail } = require("../src/utils/email");
    prisma.user.findUnique.mockResolvedValue(null);
    const res = await withUa(realRequest(app)).post("/api/auth/resend-code").send({ userId: USER.id });
    expect(res.status).toBe(200);
    expect(sendEmail).not.toHaveBeenCalled();
  });

  it("resend: waits a minute between codes, and caps codes per hour", async () => {
    prisma.user.findUnique.mockResolvedValue({ id: USER.id, email: "ama@example.com", emailVerifiedAt: null, phoneVerified: false });
    prisma.smsVerification.findMany.mockResolvedValue([{ createdAt: new Date(now - 10000) }]);
    expect((await withUa(realRequest(app)).post("/api/auth/resend-code").send({ userId: USER.id })).status).toBe(429);
    prisma.smsVerification.findMany.mockResolvedValue(Array.from({ length: 5 }, (_, i) => ({ createdAt: new Date(now - 120000 * (i + 1)) })));
    expect((await withUa(realRequest(app)).post("/api/auth/resend-code").send({ userId: USER.id })).status).toBe(429);
  });

  it("resend: gives a fresh code and closes the old ones", async () => {
    const { sendEmail } = require("../src/utils/email");
    prisma.user.findUnique.mockResolvedValue({ id: USER.id, fullName: "Ama", email: "ama@example.com", emailVerifiedAt: null, phoneVerified: false });
    prisma.smsVerification.findMany.mockResolvedValue([{ createdAt: new Date(now - 120000) }]);
    const res = await withUa(realRequest(app)).post("/api/auth/resend-code").send({ userId: USER.id });
    expect(res.status).toBe(200);
    expect(prisma.smsVerification.updateMany).toHaveBeenCalledWith(expect.objectContaining({ where: { userId: USER.id, verifiedAt: null } }));
    expect(sendEmail).toHaveBeenCalledTimes(1);
  });

  it("login is refused until the email is verified, and says where to go", async () => {
    const hash = await bcrypt.hash("Correct#Horse9", 4);
    prisma.user.findUnique.mockResolvedValue({ ...USER, passwordHash: hash, phoneVerified: false, emailVerifiedAt: null, isSuspended: false });
    const res = await withUa(realRequest(app)).post("/api/auth/login").send({ identifier: "0244000000", password: "Correct#Horse9" });
    expect(res.status).toBe(403);
    expect(res.body.code).toBe("VERIFY_REQUIRED");
    expect(prisma.session.create).not.toHaveBeenCalled();
  });

  it("login works once the email is verified", async () => {
    const hash = await bcrypt.hash("Correct#Horse9", 4);
    prisma.user.findUnique.mockResolvedValue({ ...USER, passwordHash: hash, phoneVerified: false, emailVerifiedAt: new Date(), isSuspended: false });
    prisma.session.create.mockResolvedValue({ id: "s", expiresAt: new Date(now + 86400000) });
    const res = await withUa(realRequest(app)).post("/api/auth/login").send({ identifier: "0244000000", password: "Correct#Horse9" });
    expect(res.status).toBe(200);
    expect(res.body.user.emailVerified).toBe(true);
  });
});

describe("provider approval", () => {
  const ADMIN_ID = "33333333-3333-4333-8333-333333333333";
  const PROVIDER = "22222222-2222-4222-8222-222222222222";
  const asUser = (id, role) => {
    prisma.session.findUnique.mockResolvedValue({ ...activeSession(), user: { id, role, phoneNumber: "0244000000", isSuspended: false } });
    return `Bearer ${signAccessToken({ id, role, phoneNumber: "0244000000" }, "sess-1")}`;
  };
  const listingBody = { type: "rental", title: "Two bedroom flat", price: 1500 };

  it("a provider who isn't approved yet gets their listing held for review", async () => {
    const auth = asUser(PROVIDER, "landlord");
    prisma.user.findUnique.mockResolvedValue({ providerApprovedAt: null });
    prisma.listing.create.mockResolvedValue({ id: "l1" });
    await withUa(realRequest(app)).post("/api/listings").set("Authorization", auth).send(listingBody);
    expect(prisma.listing.create.mock.calls[0][0].data.status).toBe("pending_review");
  });

  it("an approved provider goes live straight away", async () => {
    const auth = asUser(PROVIDER, "landlord");
    prisma.user.findUnique.mockResolvedValue({ providerApprovedAt: new Date() });
    prisma.listing.create.mockResolvedValue({ id: "l1" });
    await withUa(realRequest(app)).post("/api/listings").set("Authorization", auth).send(listingBody);
    expect(prisma.listing.create.mock.calls[0][0].data.status).toBe("active");
  });

  it("an unapproved provider can't switch a listing on themselves", async () => {
    const auth = asUser(PROVIDER, "landlord");
    prisma.listing.findUnique.mockResolvedValue({ id: "l1", ownerId: PROVIDER, type: "rental", status: "inactive" });
    prisma.user.findUnique.mockResolvedValue({ providerApprovedAt: null });
    prisma.listing.update.mockResolvedValue({ id: "l1", media: [] });
    await withUa(realRequest(app)).patch("/api/listings/44444444-4444-4444-8444-444444444444").set("Authorization", auth).send({ status: "active" });
    expect(prisma.listing.update.mock.calls[0][0].data).not.toHaveProperty("status");
  });

  it("an admin approving a provider puts their waiting listings live", async () => {
    const auth = asUser(ADMIN_ID, "admin");
    prisma.user.findUnique.mockResolvedValue({ id: PROVIDER, role: "landlord", providerApprovedAt: null });
    prisma.user.update.mockResolvedValue({ id: PROVIDER });
    prisma.listing.updateMany = jest.fn().mockResolvedValue({ count: 2 });
    const res = await withUa(realRequest(app)).patch(`/api/admin/users/${PROVIDER}`).set("Authorization", auth).send({ providerApproved: true });
    expect(res.status).toBe(200);
    expect(prisma.user.update.mock.calls[0][0].data.providerApprovedAt).toBeInstanceOf(Date);
    expect(prisma.listing.updateMany).toHaveBeenCalledWith({ where: { ownerId: PROVIDER, status: "pending_review" }, data: { status: "active" } });
  });

  it("revoking approval takes live listings back for review", async () => {
    const auth = asUser(ADMIN_ID, "admin");
    prisma.user.findUnique.mockResolvedValue({ id: PROVIDER, role: "landlord", providerApprovedAt: new Date() });
    prisma.user.update.mockResolvedValue({ id: PROVIDER });
    prisma.listing.updateMany = jest.fn().mockResolvedValue({ count: 2 });
    await withUa(realRequest(app)).patch(`/api/admin/users/${PROVIDER}`).set("Authorization", auth).send({ providerApproved: false });
    expect(prisma.listing.updateMany).toHaveBeenCalledWith({ where: { ownerId: PROVIDER, status: "active" }, data: { status: "pending_review" } });
  });

  it("only admins can approve", async () => {
    const auth = asUser(PROVIDER, "landlord");
    const res = await withUa(realRequest(app)).patch(`/api/admin/users/${PROVIDER}`).set("Authorization", auth).send({ providerApproved: true });
    expect(res.status).toBe(403);
  });
});

describe("OAuth account takeover protection", () => {
  it("won't attach a Microsoft login to an existing account by email", async () => {
    verifyOAuthIdToken.mockResolvedValue({ sub: "ms-sub", email: "ama@example.com", name: "Mallory", xms_edov: true });
    prisma.user.findFirst.mockResolvedValueOnce(null).mockResolvedValueOnce({ ...USER, oauthSubject: null });
    const res = await withUa(realRequest(app)).post("/api/auth/oauth").send({ provider: "microsoft", idToken: "x" });
    expect(res.status).toBe(409);
    expect(prisma.user.update).not.toHaveBeenCalled();
  });
});

describe("password reset", () => {
  it("answers the same whether or not the email exists", async () => {
    prisma.user.findFirst.mockResolvedValueOnce(null);
    const a = await withUa(realRequest(app)).post("/api/auth/forgot-password").send({ email: "nobody@example.com" });
    prisma.user.findFirst.mockResolvedValueOnce({ ...USER, isSuspended: false });
    const b = await withUa(realRequest(app)).post("/api/auth/forgot-password").send({ email: "ama@example.com" });
    expect(a.status).toBe(200);
    expect(a.body).toEqual(b.body);
  });

  it("rejects an expired reset link", async () => {
    prisma.passwordResetToken.findUnique.mockResolvedValue({ usedAt: null, expiresAt: new Date(now - 1000), user: USER });
    const res = await withUa(realRequest(app)).post("/api/auth/reset-password").send({ token: "a".repeat(43), newPassword: "N3w!Passphrase" });
    expect(res.status).toBe(400);
  });
});

describe("booking price is set by the server", () => {
  it("ignores a client-supplied totalAmount", async () => {
    prisma.session.findUnique.mockResolvedValue(activeSession());
    const tx = {
      listing: { findUnique: jest.fn().mockResolvedValue({ id: "l1", type: "rental", status: "active", price: "2500.00", currency: "GHS" }) },
      roomType: { findUnique: jest.fn() },
      booking: { findMany: jest.fn().mockResolvedValue([]), create: jest.fn(({ data }) => ({ id: "b1", ...data })) },
    };
    prisma.$transaction.mockImplementation((fn) => fn(tx));
    const res = await withUa(realRequest(app))
      .post("/api/bookings")
      .set("Authorization", `Bearer ${signAccessToken(USER, "sess-1")}`)
      .send({ listingId: "22222222-2222-4222-8222-222222222222", totalAmount: 1, currency: "USD" });
    expect(res.status).toBe(201);
    expect(String(tx.booking.create.mock.calls[0][0].data.totalAmount)).toBe("2500.00");
    expect(tx.booking.create.mock.calls[0][0].data.currency).toBe("GHS");
  });
});

describe("hotel booking price", () => {
  it("charges room price x nights and rejects a room type from another listing", async () => {
    prisma.session.findUnique.mockResolvedValue(activeSession());
    const listing = { id: "l1", type: "hotel", status: "active", price: "1", currency: "GHS" };
    const tx = {
      listing: { findUnique: jest.fn().mockResolvedValue(listing) },
      roomType: { findUnique: jest.fn() },
      booking: { findMany: jest.fn().mockResolvedValue([]), create: jest.fn(({ data }) => ({ id: "b1", ...data })) },
    };
    prisma.$transaction.mockImplementation((fn) => fn(tx));
    const auth = `Bearer ${signAccessToken(USER, "sess-1")}`;
    const body = {
      listingId: "22222222-2222-4222-8222-222222222222",
      roomTypeId: "33333333-3333-4333-8333-333333333333",
      checkIn: "2027-01-10",
      checkOut: "2027-01-13",
    };

    tx.roomType.findUnique.mockResolvedValue({ id: body.roomTypeId, listingId: "l1", pricePerNight: "450.50", quantityAvailable: 2 });
    const ok = await withUa(realRequest(app)).post("/api/bookings").set("Authorization", auth).send(body);
    expect(ok.status).toBe(201);
    expect(tx.booking.create.mock.calls[0][0].data.totalAmount).toBe("1351.50");

    tx.roomType.findUnique.mockResolvedValue({ id: body.roomTypeId, listingId: "other-listing", pricePerNight: "1.00", quantityAvailable: 2 });
    const bad = await withUa(realRequest(app)).post("/api/bookings").set("Authorization", auth).send(body);
    expect(bad.status).toBe(400);
  });
});

describe("CORS in production", () => {
  const env = { ...process.env };
  afterEach(() => {
    process.env = { ...env };
  });

  it("blocks all browser origins when ALLOWED_ORIGINS is missing", (done) => {
    process.env.NODE_ENV = "production";
    delete process.env.ALLOWED_ORIGINS;
    require("../src/config/cors")().origin("https://evil.example", (err) => {
      expect(err).toBeInstanceOf(Error);
      done();
    });
  });
});

describe("session hijack protection", () => {
  const token = signAccessToken(USER, "sess-1");

  it("rejects a stolen access token used from a different device and kills the session", async () => {
    prisma.session.findUnique.mockResolvedValue(activeSession());
    const res = await realRequest(app).get("/api/auth/me").set("User-Agent", UA_LINUX_FIREFOX).set("Authorization", `Bearer ${token}`);
    expect(res.status).toBe(401);
    expect(prisma.session.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ revokeReason: "device_mismatch" }) })
    );
    expect(prisma.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ action: "auth.session_hijack_blocked" }) })
    );
  });

  it("rejects a stolen refresh cookie used from a different device", async () => {
    prisma.session.findUnique.mockResolvedValueOnce({ ...activeSession(), userId: USER.id, user: { ...USER, isSuspended: false } });
    const res = await realRequest(app)
      .post("/api/auth/refresh")
      .set("User-Agent", UA_LINUX_FIREFOX)
      .set("X-Requested-With", "rooma")
      .set("Cookie", "rooma_rt=stolen");
    expect(res.status).toBe(401);
    expect(res.body.accessToken).toBeUndefined();
  });

  it("signs an admin out of their other device when they log in again", async () => {
    const hash = await bcrypt.hash("Correct#Horse9", 4);
    prisma.user.findUnique.mockResolvedValue({ ...USER, role: "admin", passwordHash: hash, phoneVerified: true, isSuspended: false });
    prisma.session.create.mockResolvedValue({ id: "new", expiresAt: new Date(now + 3600000) });
    prisma.session.findMany.mockResolvedValue([{ id: "new" }, { id: "old-laptop" }]);
    process.env.ADMIN_ACCESS_CODE = "a-long-random-admin-code-123";
    const gate = await withUa(realRequest(app)).post("/api/auth/admin-gate").set("X-Forwarded-For", "198.51.100.200").send({ accessCode: "a-long-random-admin-code-123" });
    const res = await withUa(realRequest(app)).post("/api/auth/admin-login").set("X-Forwarded-For", "198.51.100.201").send({ identifier: "0244000000", password: "Correct#Horse9", gateToken: gate.body.gateToken });
    expect(res.status).toBe(200);
    expect(prisma.session.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: { in: ["old-laptop"] } }, data: expect.objectContaining({ revokeReason: "session_limit" }) })
    );
  });

  it("ends a normal user's session after a day without activity", async () => {
    prisma.session.findUnique.mockResolvedValue(activeSession({ lastUsedAt: new Date(now - 25 * 3600000) }));
    const res = await withUa(realRequest(app)).get("/api/auth/me").set("Authorization", `Bearer ${token}`);
    expect(res.status).toBe(401);
  });

  it("ends an admin session after 30 idle minutes", async () => {
    prisma.session.findUnique.mockResolvedValue(
      activeSession({ lastUsedAt: new Date(now - 31 * 60000), user: { ...activeSession().user, role: "admin" } })
    );
    const res = await withUa(realRequest(app)).get("/api/auth/me").set("Authorization", `Bearer ${token}`);
    expect(res.status).toBe(401);
  });
});

describe("payout changes need the password again", () => {
  const token = signAccessToken(USER, "sess-1");
  let hash;
  beforeAll(async () => {
    hash = await bcrypt.hash("Correct#Horse9", 4);
  });

  it("refuses without the current password", async () => {
    prisma.session.findUnique.mockResolvedValue(activeSession());
    prisma.user.findUnique.mockResolvedValue({ ...USER, passwordHash: hash });
    const res = await withUa(realRequest(app))
      .patch("/api/payout/me")
      .set("Authorization", `Bearer ${token}`)
      .send({ payoutMethod: "mtn_momo", payoutMomoNumber: "0550000000" });
    expect(res.status).toBe(403);
    expect(res.body.code).toBe("REAUTH_REQUIRED");
    expect(prisma.user.update).not.toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ payoutMethod: "mtn_momo" }) }));
  });

  it("allows the change with the right password", async () => {
    prisma.session.findUnique.mockResolvedValue(activeSession());
    prisma.user.findUnique.mockResolvedValue({ ...USER, passwordHash: hash });
    prisma.user.update.mockResolvedValue({ payoutMethod: "mtn_momo" });
    const res = await withUa(realRequest(app))
      .patch("/api/payout/me")
      .set("Authorization", `Bearer ${token}`)
      .send({ payoutMethod: "mtn_momo", payoutMomoNumber: "0550000000", currentPassword: "Correct#Horse9" });
    expect(res.status).toBe(200);
  });
});

describe("stronger passwords", () => {
  it.each([
    ["too short", "Ab1!short"],
    ["no symbol", "Abcdefgh123"],
    ["no uppercase", "abcdefg#123"],
  ])("rejects a password that is %s", async (_why, password) => {
    const res = await withUa(realRequest(app)).post("/api/auth/signup").send({ fullName: "Kofi Boateng", phoneNumber: "0244000003", password });
    expect(res.status).toBe(400);
  });

  it("rejects a password containing the user's own name", async () => {
    prisma.user.findUnique.mockResolvedValue(null);
    const res = await withUa(realRequest(app))
      .post("/api/auth/signup")
      .send({ fullName: "Kofi Boateng", phoneNumber: "0244000003", email: "kofi@example.com", password: "Boateng#2026x" });
    expect(res.status).toBe(400);
    expect(res.body.issues[0].message).toMatch(/name/);
  });
});
