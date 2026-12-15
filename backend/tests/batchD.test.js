// Student verification, student-only hostels, saved searches and alerts.
const request = require("supertest");
const prisma = require("../src/config/prisma");
const app = require("../src/app");
const { signAccessToken } = require("../src/utils/jwt");
const { isSchoolEmail } = require("../src/utils/studentAccess");
const { matchesFilters, runAlerts } = require("../src/utils/searchAlerts");
const { hashCode } = require("../src/utils/otp");

jest.mock("@prisma/client", () => ({ Prisma: { TransactionIsolationLevel: { Serializable: "Serializable" } } }));
jest.mock("../src/utils/email", () => ({ sendEmail: jest.fn().mockResolvedValue({ sent: true }), sendOtpEmail: jest.fn() }));
const { sendEmail } = require("../src/utils/email");

const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";
const now = Date.now();
const id = (n) => `${String(n).repeat(8)}-${String(n).repeat(4)}-4${String(n).repeat(3)}-8${String(n).repeat(3)}-${String(n).repeat(12)}`;
const GUEST = id(1), OWNER = id(2), OTHER = id(4), LISTING = id(5), SEARCH = id(6);
function as(userId, role) {
  prisma.session.findUnique.mockResolvedValue({
    id: "sess-d", revokedAt: null, expiresAt: new Date(now + 86400000), lastUsedAt: new Date(now),
    createdAt: new Date(now - 3600000), reauthAt: null, deviceKey: "web:chrome:windows",
    user: { id: userId, role, phoneNumber: "0244000000", isSuspended: false },
  });
  return `Bearer ${signAccessToken({ id: userId, role, phoneNumber: "0244000000" }, "sess-d")}`;
}
const api = (method, path, auth) => {
  const r = request(app)[method](path).set("User-Agent", UA).set("X-Requested-With", "rooma");
  return auth ? r.set("Authorization", auth) : r;
};
beforeEach(() => { jest.clearAllMocks(); prisma.user.findUnique.mockReset(); prisma.listing.findMany.mockResolvedValue([]); });

describe("school email rule", () => {
  it("accepts Ghanaian school domains only", () => {
    expect(isSchoolEmail("ama@st.ug.edu.gh")).toBe(true);
    expect(isSchoolEmail("kofi@knust.edu.gh")).toBe(true);
    expect(isSchoolEmail("x@somewhere.ac.gh")).toBe(true);
    expect(isSchoolEmail("x@gmail.com")).toBe(false);
    expect(isSchoolEmail("x@edu.gh.evil.com")).toBe(false);
    expect(isSchoolEmail("not an email")).toBe(false);
  });
});

describe("student verification", () => {
  it("sends a code to a school email and refuses other emails", async () => {
    prisma.user.findFirst.mockResolvedValue(null);
    prisma.studentVerification.findFirst.mockResolvedValue(null);
    prisma.studentVerification.create.mockResolvedValue({});
    expect((await api("post", "/api/students/verify/start", as(GUEST, "seeker")).send({ schoolEmail: "ama@ucc.edu.gh" })).status).toBe(200);
    expect(sendEmail).toHaveBeenCalledWith(expect.objectContaining({ to: "ama@ucc.edu.gh" }));
    expect((await api("post", "/api/students/verify/start", as(GUEST, "seeker")).send({ schoolEmail: "ama@gmail.com" })).status).toBe(400);
    expect((await api("post", "/api/students/verify/start").send({ schoolEmail: "ama@ucc.edu.gh" })).status).toBe(401);
  });
  it("one school email can't verify two accounts", async () => {
    prisma.user.findFirst.mockResolvedValue({ id: OTHER });
    expect((await api("post", "/api/students/verify/start", as(GUEST, "seeker")).send({ schoolEmail: "ama@ucc.edu.gh" })).status).toBe(409);
  });
  it("the right code verifies; a wrong one does not; attempts are capped", async () => {
    const row = { id: id(7), userId: GUEST, schoolEmail: "ama@ucc.edu.gh", codeHash: hashCode("ABCD2345") };
    prisma.studentVerification.findFirst.mockResolvedValue(row);
    prisma.studentVerification.updateMany.mockResolvedValue({ count: 1 });
    prisma.$transaction.mockResolvedValue([]);
    expect((await api("post", "/api/students/verify/confirm", as(GUEST, "seeker")).send({ code: "WRONG123" })).status).toBe(400);
    expect((await api("post", "/api/students/verify/confirm", as(GUEST, "seeker")).send({ code: "abcd-2345" })).status).toBe(200);
    prisma.studentVerification.updateMany.mockResolvedValue({ count: 0 });
    expect((await api("post", "/api/students/verify/confirm", as(GUEST, "seeker")).send({ code: "ABCD2345" })).status).toBe(400);
  });
});

describe("student-only hostels", () => {
  const hidden = { id: LISTING, ownerId: OWNER, status: "active", type: "hostel", title: "Campus Hostel", studentsOnly: true, media: [], price: "900" };
  it("only institutions can switch it on", async () => {
    const body = { type: "hostel", title: "Campus hostel", price: 900, studentsOnly: true };
    expect((await api("post", "/api/listings", as(OWNER, "landlord")).send(body)).status).toBe(403);
    expect((await api("post", "/api/listings", as(OWNER, "institution")).send({ ...body, type: "hotel" })).status).toBe(403);
  });
  it("search hides them from visitors and unverified users, not from verified students", async () => {
    await api("get", "/api/listings");
    expect(JSON.stringify(prisma.listing.findMany.mock.calls[0][0].where)).toContain('"studentsOnly":false');
    prisma.user.findUnique.mockResolvedValue({ studentVerifiedAt: null });
    await api("get", "/api/listings", as(GUEST, "seeker"));
    expect(JSON.stringify(prisma.listing.findMany.mock.calls[1][0].where)).toContain('"studentsOnly":false');
    prisma.user.findUnique.mockResolvedValue({ studentVerifiedAt: new Date() });
    await api("get", "/api/listings", as(GUEST, "seeker"));
    expect(JSON.stringify(prisma.listing.findMany.mock.calls[2][0].where)).not.toContain("studentsOnly");
  });
  it("the detail page is a 404 for outsiders, open to verified students and the owner", async () => {
    prisma.listing.findUnique.mockResolvedValue(hidden);
    expect((await api("get", `/api/listings/${LISTING}`)).status).toBe(404);
    prisma.user.findUnique.mockResolvedValue({ studentVerifiedAt: null });
    expect((await api("get", `/api/listings/${LISTING}`, as(GUEST, "seeker"))).status).toBe(404);
    prisma.user.findUnique.mockResolvedValue({ studentVerifiedAt: new Date() });
    expect((await api("get", `/api/listings/${LISTING}`, as(GUEST, "seeker"))).status).toBe(200);
    expect((await api("get", `/api/listings/${LISTING}`, as(OWNER, "institution"))).status).toBe(200);
  });
  it("availability and chat are also closed to outsiders", async () => {
    prisma.listing.findUnique.mockResolvedValue(hidden);
    prisma.user.findUnique.mockResolvedValue({ studentVerifiedAt: null });
    expect((await api("get", `/api/listings/${LISTING}/availability`, as(GUEST, "seeker"))).status).toBe(404);
    expect((await api("post", `/api/listings/${LISTING}/conversations`, as(GUEST, "seeker")).send({ body: "hello" })).status).toBe(404);
  });
});

describe("saved searches", () => {
  const filters = { type: "hostel", maxPrice: 2000 };
  it("needs a login; saves clean filters; refuses unknown ones", async () => {
    expect((await api("get", "/api/saved-searches")).status).toBe(401);
    prisma.savedSearch.count.mockResolvedValue(0);
    prisma.savedSearch.create.mockResolvedValue({ id: SEARCH, name: "Cheap hostels", filters, alertsOn: true, createdAt: new Date() });
    expect((await api("post", "/api/saved-searches", as(GUEST, "seeker")).send({ name: "Cheap hostels", filters })).status).toBe(201);
    expect((await api("post", "/api/saved-searches", as(GUEST, "seeker")).send({ name: "x", filters: { ...filters, $where: "1" } })).status).toBe(400);
  });
  it("caps how many a person can keep", async () => {
    prisma.savedSearch.count.mockResolvedValue(10);
    expect((await api("post", "/api/saved-searches", as(GUEST, "seeker")).send({ name: "one more", filters })).status).toBe(400);
  });
  it("only the owner can change or delete one", async () => {
    prisma.savedSearch.updateMany.mockResolvedValue({ count: 0 });
    expect((await api("patch", `/api/saved-searches/${SEARCH}`, as(OTHER, "seeker")).send({ alertsOn: false })).status).toBe(404);
    prisma.savedSearch.deleteMany.mockResolvedValue({ count: 0 });
    expect((await api("delete", `/api/saved-searches/${SEARCH}`, as(OTHER, "seeker"))).status).toBe(404);
    expect(prisma.savedSearch.deleteMany).toHaveBeenCalledWith({ where: { id: SEARCH, userId: OTHER } });
  });
});

describe("alert matching", () => {
  const listing = { id: LISTING, ownerId: OWNER, status: "active", type: "hostel", title: "Campus Hostel Kumasi", price: "900", currency: "GHS", latitude: 6.69, longitude: -1.62, hostelDetails: { universityId: id(9) }, studentsOnly: false };
  it("matches on type, price, text, university and distance", () => {
    expect(matchesFilters({ type: "hostel", maxPrice: 1000 }, listing)).toBe(true);
    expect(matchesFilters({ type: "hotel" }, listing)).toBe(false);
    expect(matchesFilters({ maxPrice: 500 }, listing)).toBe(false);
    expect(matchesFilters({ search: "kumasi" }, listing)).toBe(true);
    expect(matchesFilters({ universityId: id(9) }, listing)).toBe(true);
    expect(matchesFilters({ universityId: id(3) }, listing)).toBe(false);
    expect(matchesFilters({ lat: 6.7, lng: -1.6, radiusKm: 10 }, listing)).toBe(true);
    expect(matchesFilters({ lat: 9.4, lng: -0.8, radiusKm: 10 }, listing)).toBe(false);
  });
  it("emails each matching person once, skips owners, students-only and recent alerts", async () => {
    const user = (n, extra = {}) => ({ id: id(n), email: `u${n}@x.com`, fullName: "U", isSuspended: false, studentVerifiedAt: null, ...extra });
    prisma.savedSearch.findMany.mockResolvedValue([
      { id: id(11), name: "A", filters: { type: "hostel" }, lastAlertAt: null, user: user(1) },
      { id: id(12), name: "A2", filters: { type: "hostel" }, lastAlertAt: null, user: user(1) },
      { id: id(13), name: "B", filters: { type: "hostel" }, lastAlertAt: new Date(), user: user(3) },
      { id: id(14), name: "C", filters: { type: "hotel" }, lastAlertAt: null, user: user(4) },
      { id: id(15), name: "D", filters: {}, lastAlertAt: null, user: user(7, { isSuspended: true }) },
    ]);
    prisma.savedSearch.update.mockResolvedValue({});
    expect(await runAlerts(listing)).toBe(1);
    expect(sendEmail).toHaveBeenCalledTimes(1);
    expect(sendEmail.mock.calls[0][0].to).toBe("u1@x.com");
    sendEmail.mockClear();
    prisma.savedSearch.findMany.mockResolvedValue([{ id: id(11), name: "A", filters: {}, lastAlertAt: null, user: user(1) }]);
    expect(await runAlerts({ ...listing, studentsOnly: true })).toBe(0);
    prisma.savedSearch.findMany.mockResolvedValue([{ id: id(11), name: "A", filters: {}, lastAlertAt: null, user: user(1, { studentVerifiedAt: new Date() }) }]);
    expect(await runAlerts({ ...listing, studentsOnly: true })).toBe(1);
    expect(await runAlerts({ ...listing, status: "pending_review" })).toBe(0);
  });
});

describe("operations", () => {
  it("/ready answers ok when the database does, 503 when it doesn't", async () => {
    prisma.$queryRaw = jest.fn().mockResolvedValue([{ "?column?": 1 }]);
    expect((await api("get", "/ready")).body).toEqual({ status: "ok", database: "ok" });
    prisma.$queryRaw = jest.fn().mockRejectedValue(new Error("secret connection string"));
    const bad = await api("get", "/ready");
    expect(bad.status).toBe(503);
    expect(JSON.stringify(bad.body)).not.toContain("secret");
  });
  it("browser error reports need the app header, are trimmed and return 204", async () => {
    const ok = await request(app).post("/api/client-errors").set("User-Agent", UA).set("X-Requested-With", "rooma")
      .send({ message: "Boom", stack: "at x", page: "/listings/1?token=secret" });
    expect(ok.status).toBe(204);
    expect((await request(app).post("/api/client-errors").set("User-Agent", UA).send({ message: "Boom" })).status).toBe(403);
    expect((await request(app).post("/api/client-errors").set("User-Agent", UA).set("X-Requested-With", "rooma").send({ message: "x".repeat(2000) })).status).toBe(400);
  });
});
