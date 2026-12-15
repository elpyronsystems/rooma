// Second sign-in step (fingerprint / face ID passkeys + authenticator app +
// recovery codes) and "near me" listing search.
process.env.ALLOWED_ORIGINS = "https://rooma.elpi.dev";
const request = require("supertest");
const bcrypt = require("bcryptjs");
const prisma = require("../src/config/prisma");
const app = require("../src/app");
const mfa = require("../src/utils/mfa");
const { signAccessToken } = require("../src/utils/jwt");

jest.mock("@prisma/client", () => ({ Prisma: { TransactionIsolationLevel: { Serializable: "Serializable" } } }));
jest.mock("../src/utils/email", () => ({ sendEmail: jest.fn().mockResolvedValue({ sent: true }), sendOtpEmail: jest.fn() }));
jest.mock("@simplewebauthn/server", () => ({
  generateRegistrationOptions: jest.fn().mockResolvedValue({ challenge: "reg-challenge", rp: { id: "rooma.elpi.dev" } }),
  verifyRegistrationResponse: jest.fn(),
  generateAuthenticationOptions: jest.fn().mockResolvedValue({ challenge: "auth-challenge" }),
  verifyAuthenticationResponse: jest.fn(),
}));
const webauthn = require("@simplewebauthn/server");

const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";
const ORIGIN = "https://rooma.elpi.dev";
const now = Date.now();
const UID = "11111111-1111-4111-8111-111111111111";
const ADMIN = "33333333-3333-4333-8333-333333333333";
const PASSWORD = "Correct#Horse9";
let hash;
let ipN = 0;

const api = (method, path) => request(app)[method](path).set("User-Agent", UA).set("Origin", ORIGIN).set("X-Forwarded-For", `192.0.2.${++ipN}`);

function as(userId, role = "seeker") {
  prisma.session.findUnique.mockResolvedValue({
    id: "sess-m", revokedAt: null, expiresAt: new Date(now + 86400000), lastUsedAt: new Date(now),
    createdAt: new Date(now - 3600000), reauthAt: null, deviceKey: "web:chrome:windows",
    user: { id: userId, role, phoneNumber: "0244000000", isSuspended: false },
  });
  return `Bearer ${signAccessToken({ id: userId, role, phoneNumber: "0244000000" }, "sess-m")}`;
}

const SECRET = mfa.newTotpSecret();
const baseUser = () => ({
  id: UID, role: "seeker", fullName: "Ama Mensah", email: "ama@example.com", phoneNumber: "0244000000",
  passwordHash: hash, phoneVerified: false, emailVerifiedAt: new Date(), isSuspended: false,
  failedLoginCount: 0, lockedUntil: null,
  totpSecretEnc: mfa.encryptSecret(SECRET), totpEnabledAt: new Date(), totpLastStep: null, mfaRecoveryHashes: [],
});
const currentCode = (offsetSteps = 0) => mfa.hotp(SECRET, Math.floor(Date.now() / 1000 / 30) + offsetSteps);

beforeAll(async () => { hash = await bcrypt.hash(PASSWORD, 4); });
beforeEach(() => {
  jest.clearAllMocks();
  prisma.session.create.mockResolvedValue({ id: "s", expiresAt: new Date(now + 86400000) });
  prisma.session.findMany.mockResolvedValue([]);
  prisma.session.findFirst.mockResolvedValue(null);
  prisma.auditLog.create.mockResolvedValue({});
  prisma.user.update.mockResolvedValue({});
  prisma.webauthnCredential.count.mockResolvedValue(0);
});

describe("totp helper", () => {
  it("matches the RFC 6238 test vector", () => {
    expect(mfa.hotp(mfa.base32Encode(Buffer.from("12345678901234567890")), 1)).toBe("287082");
  });
  it("keeps the secret encrypted at rest", () => {
    const enc = mfa.encryptSecret(SECRET);
    expect(enc).not.toContain(SECRET);
    expect(mfa.decryptSecret(enc)).toBe(SECRET);
  });
});

describe("login with a second step", () => {
  async function passwordStep() {
    return api("post", "/api/auth/login").send({ identifier: "0244000000", password: PASSWORD });
  }

  it("stops after the password and issues no session", async () => {
    prisma.user.findUnique.mockResolvedValue(baseUser());
    const res = await passwordStep();
    expect(res.status).toBe(200);
    expect(res.body.mfaRequired).toBe(true);
    expect(res.body.accessToken).toBeUndefined();
    expect(res.headers["set-cookie"]).toBeUndefined();
    expect(prisma.session.create).not.toHaveBeenCalled();
    expect(res.body.methods).toEqual({ passkey: false, authenticatorApp: true });
  });

  it("reports passkeys when the account has one", async () => {
    prisma.user.findUnique.mockResolvedValue({ ...baseUser(), totpEnabledAt: null });
    prisma.webauthnCredential.count.mockResolvedValue(1);
    const res = await passwordStep();
    expect(res.body.methods).toEqual({ passkey: true, authenticatorApp: false });
  });

  it("accounts without a second step sign in as before", async () => {
    prisma.user.findUnique.mockResolvedValue({ ...baseUser(), totpEnabledAt: null, totpSecretEnc: null });
    const res = await passwordStep();
    expect(res.status).toBe(200);
    expect(res.body.accessToken).toBeTruthy();
  });

  it("finishes with a correct authenticator code", async () => {
    const user = baseUser();
    prisma.user.findUnique.mockResolvedValue(user);
    const { mfaToken } = (await passwordStep()).body;
    const res = await api("post", "/api/auth/mfa/login/code").send({ mfaToken, code: currentCode() });
    expect(res.status).toBe(200);
    expect(res.body.accessToken).toBeTruthy();
    expect(prisma.session.create).toHaveBeenCalledTimes(1);
  });

  it("refuses a code that was already used", async () => {
    const step = Math.floor(Date.now() / 1000 / 30);
    prisma.user.findUnique.mockResolvedValue({ ...baseUser(), totpLastStep: step });
    const { mfaToken } = (await passwordStep()).body;
    const res = await api("post", "/api/auth/mfa/login/code").send({ mfaToken, code: currentCode() });
    expect(res.status).toBe(401);
    expect(prisma.session.create).not.toHaveBeenCalled();
  });

  it("counts wrong codes and locks the account after five", async () => {
    prisma.user.findUnique.mockResolvedValue({ ...baseUser(), failedLoginCount: 4 });
    const { mfaToken } = (await passwordStep()).body;
    const res = await api("post", "/api/auth/mfa/login/code").send({ mfaToken, code: "000000" });
    expect(res.status).toBe(401);
    expect(prisma.user.update).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ lockedUntil: expect.any(Date) }) }));
  });

  it("a locked account can't try codes", async () => {
    prisma.user.findUnique.mockResolvedValueOnce(baseUser());
    const { mfaToken } = (await passwordStep()).body;
    prisma.user.findUnique.mockResolvedValue({ ...baseUser(), lockedUntil: new Date(now + 600000) });
    const res = await api("post", "/api/auth/mfa/login/code").send({ mfaToken, code: currentCode() });
    expect(res.status).toBe(429);
  });

  it("recovery codes work once", async () => {
    const codes = mfa.newRecoveryCodes(2);
    const user = { ...baseUser(), mfaRecoveryHashes: codes.map(mfa.hashRecovery) };
    prisma.user.findUnique.mockResolvedValue(user);
    const { mfaToken } = (await passwordStep()).body;
    const ok = await api("post", "/api/auth/mfa/login/code").send({ mfaToken, code: codes[0].toLowerCase() });
    expect(ok.status).toBe(200);
    expect(prisma.user.update).toHaveBeenCalledWith(expect.objectContaining({ data: { mfaRecoveryHashes: [mfa.hashRecovery(codes[1])] } }));
    const bad = await api("post", "/api/auth/mfa/login/code").send({ mfaToken, code: "ZZZZZ-ZZZZZ" });
    expect(bad.status).toBe(401);
  });

  it("rejects forged tokens and ordinary access tokens", async () => {
    const forged = await api("post", "/api/auth/mfa/login/code").send({ mfaToken: "not-a-token", code: "123456" });
    expect(forged.status).toBe(401);
    expect(forged.body.code).toBe("MFA_EXPIRED");
    const access = signAccessToken({ id: UID, role: "seeker", phoneNumber: "0244000000" }, "sess-m");
    const wrong = await api("post", "/api/auth/mfa/login/code").send({ mfaToken: access, code: "123456" });
    expect(wrong.status).toBe(401);
  });

  it("finishes with fingerprint or face ID", async () => {
    prisma.user.findUnique.mockResolvedValue({ ...baseUser(), totpEnabledAt: null });
    prisma.webauthnCredential.count.mockResolvedValue(1);
    const cred = { id: "c1", userId: UID, credentialId: "cred-abc", publicKey: Buffer.from("pk").toString("base64url"), counter: 3, transports: "internal" };
    prisma.webauthnCredential.findMany.mockResolvedValue([cred]);
    prisma.webauthnCredential.findFirst.mockResolvedValue(cred);
    const { mfaToken } = (await passwordStep()).body;

    const opts = await api("post", "/api/auth/mfa/login/passkey/options").send({ mfaToken });
    expect(opts.status).toBe(200);
    expect(opts.body.options.challenge).toBe("auth-challenge");

    webauthn.verifyAuthenticationResponse.mockResolvedValue({ verified: true, authenticationInfo: { newCounter: 4 } });
    const res = await api("post", "/api/auth/mfa/login/passkey").send({
      mfaToken, challengeToken: opts.body.challengeToken, response: { id: "cred-abc", type: "public-key" },
    });
    expect(res.status).toBe(200);
    expect(res.body.accessToken).toBeTruthy();
    expect(webauthn.verifyAuthenticationResponse).toHaveBeenCalledWith(expect.objectContaining({
      expectedChallenge: "auth-challenge", expectedOrigin: ORIGIN, expectedRPID: "rooma.elpi.dev", requireUserVerification: true,
    }));
    expect(prisma.webauthnCredential.update).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ counter: 4 }) }));
  });

  it("a failed fingerprint check does not sign anyone in", async () => {
    prisma.user.findUnique.mockResolvedValue({ ...baseUser(), totpEnabledAt: null });
    prisma.webauthnCredential.count.mockResolvedValue(1);
    const cred = { id: "c1", userId: UID, credentialId: "cred-abc", publicKey: "cGs", counter: 0, transports: null };
    prisma.webauthnCredential.findMany.mockResolvedValue([cred]);
    prisma.webauthnCredential.findFirst.mockResolvedValue(cred);
    const { mfaToken } = (await passwordStep()).body;
    const opts = await api("post", "/api/auth/mfa/login/passkey/options").send({ mfaToken });
    webauthn.verifyAuthenticationResponse.mockRejectedValue(new Error("bad signature"));
    const res = await api("post", "/api/auth/mfa/login/passkey").send({ mfaToken, challengeToken: opts.body.challengeToken, response: { id: "cred-abc" } });
    expect(res.status).toBe(401);
    expect(prisma.session.create).not.toHaveBeenCalled();
  });

  it("a passkey challenge from another login can't be replayed", async () => {
    prisma.user.findUnique.mockResolvedValue({ ...baseUser(), totpEnabledAt: null });
    prisma.webauthnCredential.count.mockResolvedValue(1);
    prisma.webauthnCredential.findFirst.mockResolvedValue({ id: "c1", credentialId: "cred-abc", publicKey: "cGs", counter: 0 });
    const { mfaToken } = (await passwordStep()).body;
    const registerChallenge = mfa.signChallengeToken(UID, "x", "register");
    const res = await api("post", "/api/auth/mfa/login/passkey").send({ mfaToken, challengeToken: registerChallenge, response: { id: "cred-abc" } });
    expect(res.status).toBe(400);
    expect(prisma.session.create).not.toHaveBeenCalled();
  });
});

describe("admin sign-in: access code, then fingerprint / face ID", () => {
  const CODE = "a-very-long-admin-access-code-123";
  let saved;
  beforeEach(() => { saved = process.env.ADMIN_ACCESS_CODE; process.env.ADMIN_ACCESS_CODE = CODE; });
  afterEach(() => { process.env.ADMIN_ACCESS_CODE = saved; });
  const admin = (over = {}) => ({ ...baseUser(), id: ADMIN, role: "admin", totpEnabledAt: null, totpSecretEnc: null, ...over });
  const adminLogin = async () => {
    const { gateToken } = (await api("post", "/api/auth/admin-gate").send({ accessCode: CODE })).body;
    return api("post", "/api/auth/admin-login").send({ identifier: "0244000000", password: PASSWORD, gateToken });
  };

  it("an admin with a registered device must finish with it", async () => {
    prisma.user.findUnique.mockResolvedValue(admin());
    prisma.webauthnCredential.count.mockResolvedValue(1);
    const res = await adminLogin();
    expect(res.status).toBe(200);
    expect(res.body.mfaRequired).toBe(true);
    expect(res.body.methods).toEqual({ passkey: true, authenticatorApp: false });
    expect(res.body.accessToken).toBeUndefined();
    expect(prisma.session.create).not.toHaveBeenCalled();
  });

  it("an admin who hasn't added a device yet signs in with code + password as before", async () => {
    prisma.user.findUnique.mockResolvedValue(admin());
    const res = await adminLogin();
    expect(res.status).toBe(200);
    expect(res.body.accessToken).toBeTruthy();
  });

  it("an admin's authenticator-app secret (if one somehow exists) is ignored", async () => {
    prisma.user.findUnique.mockResolvedValue(admin({ totpEnabledAt: new Date(), totpSecretEnc: mfa.encryptSecret(SECRET) }));
    const res = await adminLogin();
    expect(res.body.accessToken).toBeTruthy();
  });

  it("the normal login page still refuses admins before any second step", async () => {
    prisma.user.findUnique.mockResolvedValue(admin());
    prisma.webauthnCredential.count.mockResolvedValue(1);
    const res = await api("post", "/api/auth/login").send({ identifier: "0244000000", password: PASSWORD });
    expect(res.status).toBe(403);
    expect(res.body.mfaToken).toBeUndefined();
  });

  it("an admin can't finish with an authenticator code", async () => {
    prisma.user.findUnique.mockResolvedValue(admin());
    prisma.webauthnCredential.count.mockResolvedValue(1);
    const { mfaToken } = (await adminLogin()).body;
    const res = await api("post", "/api/auth/mfa/login/code").send({ mfaToken, code: currentCode() });
    expect(res.status).toBe(401);
    expect(prisma.session.create).not.toHaveBeenCalled();
  });
});

describe("turning the second step on and off", () => {
  it("admins can use fingerprint but not the authenticator app", async () => {
    prisma.user.findUnique.mockResolvedValue({ ...baseUser(), id: ADMIN, role: "admin" });
    const res = await api("post", "/api/auth/mfa/totp/setup").set("Authorization", as(ADMIN, "admin")).send({ password: PASSWORD });
    expect(res.status).toBe(403);
  });

  it("an admin can register fingerprint / face ID", async () => {
    prisma.user.findUnique.mockResolvedValue({ ...baseUser(), id: ADMIN, role: "admin", totpEnabledAt: null, totpSecretEnc: null });
    const res = await api("post", "/api/auth/mfa/passkey/options").set("Authorization", as(ADMIN, "admin")).send({ password: PASSWORD });
    expect(res.status).toBe(200);
  });

  it("asks for the password again", async () => {
    prisma.user.findUnique.mockResolvedValue({ ...baseUser(), totpEnabledAt: null, totpSecretEnc: null });
    const res = await api("post", "/api/auth/mfa/totp/setup").set("Authorization", as(UID)).send({ password: "Wrong#Pass123" });
    expect(res.status).toBe(401);
    expect(prisma.user.update).not.toHaveBeenCalled();
  });

  it("sets up the authenticator app and hands out recovery codes once", async () => {
    prisma.user.findUnique.mockResolvedValue({ ...baseUser(), totpEnabledAt: null, totpSecretEnc: null });
    const setup = await api("post", "/api/auth/mfa/totp/setup").set("Authorization", as(UID)).send({ password: PASSWORD });
    expect(setup.status).toBe(200);
    expect(setup.body.otpauthUrl).toMatch(/^otpauth:\/\/totp\//);
    const stored = prisma.user.update.mock.calls[0][0].data.totpSecretEnc;
    expect(stored).not.toContain(setup.body.secret);

    prisma.user.findUnique.mockResolvedValue({ ...baseUser(), totpEnabledAt: null, totpSecretEnc: stored });
    const secret = mfa.decryptSecret(stored);
    const step = Math.floor(Date.now() / 1000 / 30);
    const wrong = await api("post", "/api/auth/mfa/totp/enable").set("Authorization", as(UID)).send({ code: "000000" });
    expect(wrong.status).toBe(400);
    const ok = await api("post", "/api/auth/mfa/totp/enable").set("Authorization", as(UID)).send({ code: mfa.hotp(secret, step) });
    expect(ok.status).toBe(200);
    expect(ok.body.recoveryCodes).toHaveLength(8);
  });

  it("registers a passkey after the browser confirms it", async () => {
    prisma.user.findUnique.mockResolvedValue({ ...baseUser(), totpEnabledAt: null, totpSecretEnc: null });
    const opts = await api("post", "/api/auth/mfa/passkey/options").set("Authorization", as(UID)).send({ password: PASSWORD });
    expect(opts.status).toBe(200);
    webauthn.verifyRegistrationResponse.mockResolvedValue({
      verified: true,
      registrationInfo: { credential: { id: "new-cred", publicKey: new Uint8Array([1, 2, 3]), counter: 0, transports: ["internal"] } },
    });
    prisma.webauthnCredential.findUnique.mockResolvedValue(null);
    prisma.webauthnCredential.create.mockResolvedValue({ id: "pk1" });
    const res = await api("post", "/api/auth/mfa/passkey/register").set("Authorization", as(UID))
      .send({ challengeToken: opts.body.challengeToken, response: { id: "new-cred" }, deviceName: "My phone" });
    expect(res.status).toBe(201);
    expect(res.body.recoveryCodes).toHaveLength(8);
    expect(prisma.webauthnCredential.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ credentialId: "new-cred", userId: UID }) }));
  });

  it("refuses passkey set-up from a website address the API doesn't trust", async () => {
    prisma.user.findUnique.mockResolvedValue(baseUser());
    const res = await request(app).post("/api/auth/mfa/passkey/options").set("User-Agent", UA).set("Authorization", as(UID)).send({ password: PASSWORD });
    expect(res.status).toBe(400);
  });

  it("only removes the caller's own passkey", async () => {
    prisma.user.findUnique.mockResolvedValue(baseUser());
    prisma.webauthnCredential.deleteMany.mockResolvedValue({ count: 0 });
    const res = await api("post", "/api/auth/mfa/passkey/22222222-2222-4222-8222-222222222222/remove").set("Authorization", as(UID)).send({ password: PASSWORD });
    expect(res.status).toBe(404);
    expect(prisma.webauthnCredential.deleteMany).toHaveBeenCalledWith({ where: { id: "22222222-2222-4222-8222-222222222222", userId: UID } });
  });
});

describe("listings near me", () => {
  const row = (id, lat, lng) => ({ id, title: id, latitude: lat, longitude: lng, media: [], type: "hostel", price: "100", owner: {} });
  it("sorts nearest first, adds distance and drops places outside the radius", async () => {
    // User in Wa town centre (10.0601, -2.5099).
    prisma.listing.findMany.mockResolvedValue([
      row("far", 10.2, -2.5099), row("near", 10.0611, -2.5099), row("mid", 10.08, -2.5099),
    ]);
    const res = await request(app).get("/api/listings?lat=10.0601&lng=-2.5099&radiusKm=5").set("User-Agent", UA);
    expect(res.status).toBe(200);
    expect(res.body.map((l) => l.id)).toEqual(["near", "mid"]);
    expect(res.body[0].distanceKm).toBeLessThan(res.body[1].distanceKm);
    const where = prisma.listing.findMany.mock.calls[0][0].where;
    expect(where.latitude).toBeDefined();
  });
  it("needs both coordinates", async () => {
    const res = await request(app).get("/api/listings?lat=10.06").set("User-Agent", UA);
    expect(res.status).toBe(400);
  });
  it("rejects impossible coordinates", async () => {
    const res = await request(app).get("/api/listings?lat=999&lng=0").set("User-Agent", UA);
    expect(res.status).toBe(400);
  });
});
