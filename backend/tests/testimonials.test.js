// Weekly testimonial pop-up: public list shows approved only (and no personal
// details), the pop-up respects the weekly snooze, and only admins can approve.
const request = require("supertest");
const prisma = require("../src/config/prisma");
const app = require("../src/app");
const { signAccessToken } = require("../src/utils/jwt");
const { publicName } = require("../src/controllers/testimonials.controller");

jest.mock("@prisma/client", () => ({ Prisma: { TransactionIsolationLevel: { Serializable: "Serializable" } } }));
jest.mock("../src/utils/email", () => ({ sendEmail: jest.fn().mockResolvedValue({ sent: true }) }));

const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";
const now = Date.now();
const id = (n) => `${String(n).repeat(8)}-${String(n).repeat(4)}-4${String(n).repeat(3)}-8${String(n).repeat(3)}-${String(n).repeat(12)}`;
const USER = id(1);
const ADMIN = id(3);
const TESTI = id(7);

function as(userId, role) {
  prisma.session.findUnique.mockResolvedValue({
    id: "sess-t", revokedAt: null, expiresAt: new Date(now + 86400000), lastUsedAt: new Date(now),
    createdAt: new Date(now - 3600000), reauthAt: null, deviceKey: "web:chrome:windows",
    user: { id: userId, role, phoneNumber: "0244000000", isSuspended: false },
  });
  return `Bearer ${signAccessToken({ id: userId, role, phoneNumber: "0244000000" }, "sess-t")}`;
}
const api = (method, path, auth) => {
  const r = request(app)[method](path).set("User-Agent", UA);
  return auth ? r.set("Authorization", auth) : r;
};

beforeEach(() => {
  jest.clearAllMocks();
  prisma.session.update.mockResolvedValue({});
});

describe("public testimonials", () => {
  test("lists approved only, with a short public name and no email", async () => {
    prisma.testimonial.findMany.mockResolvedValue([
      { id: TESTI, quote: "Found my hostel in a day.", rating: 5, user: { fullName: "Ama Serwaa Mensah", role: "seeker", email: "ama@x.com" } },
    ]);
    const res = await api("get", "/api/testimonials");
    expect(res.status).toBe(200);
    expect(prisma.testimonial.findMany.mock.calls[0][0].where).toEqual({ status: "approved" });
    expect(res.body[0]).toEqual({ id: TESTI, quote: "Found my hostel in a day.", rating: 5, author: "Ama M.", role: "Guest" });
    expect(JSON.stringify(res.body)).not.toContain("ama@x.com");
  });

  test("publicName never leaks a full name", () => {
    expect(publicName("Kwabena Owusu")).toBe("Kwabena O.");
    expect(publicName("Efua")).toBe("Efua");
    expect(publicName("")).toBe("Rooma user");
  });
});

describe("weekly pop-up", () => {
  test("requires sign-in", async () => {
    expect((await api("get", "/api/testimonials/prompt")).status).toBe(401);
    expect((await api("post", "/api/testimonials").send({ quote: "x".repeat(30), rating: 5 })).status).toBe(401);
  });

  test("due when the account is over a day old and not snoozed", async () => {
    prisma.user.findUnique.mockResolvedValue({ createdAt: new Date(now - 3 * 86400000), testimonialSnoozedUntil: null, isSuspended: false, role: "seeker" });
    const res = await api("get", "/api/testimonials/prompt", as(USER, "seeker"));
    expect(res.body).toEqual({ due: true });
  });

  test("not due on a brand-new account, while snoozed, or for admins", async () => {
    prisma.user.findUnique.mockResolvedValue({ createdAt: new Date(now - 3600000), testimonialSnoozedUntil: null, isSuspended: false, role: "seeker" });
    expect((await api("get", "/api/testimonials/prompt", as(USER, "seeker"))).body.due).toBe(false);

    prisma.user.findUnique.mockResolvedValue({ createdAt: new Date(now - 9 * 86400000), testimonialSnoozedUntil: new Date(now + 86400000), isSuspended: false, role: "seeker" });
    expect((await api("get", "/api/testimonials/prompt", as(USER, "seeker"))).body.due).toBe(false);

    prisma.user.findUnique.mockResolvedValue({ createdAt: new Date(now - 9 * 86400000), testimonialSnoozedUntil: null, isSuspended: false, role: "admin" });
    expect((await api("get", "/api/testimonials/prompt", as(ADMIN, "admin"))).body.due).toBe(false);
  });

  test("snooze pushes the next pop-up a week out", async () => {
    prisma.user.update.mockResolvedValue({});
    const res = await api("post", "/api/testimonials/snooze", as(USER, "seeker"));
    expect(res.status).toBe(200);
    const until = prisma.user.update.mock.calls[0][0].data.testimonialSnoozedUntil.getTime();
    expect(until - Date.now()).toBeGreaterThan(6.9 * 86400000);
  });
});

describe("submitting", () => {
  test("creates a pending testimonial and snoozes for a week", async () => {
    prisma.user.findUnique.mockResolvedValue({ testimonialSnoozedUntil: null, isSuspended: false });
    prisma.testimonial.create.mockResolvedValue({ id: TESTI });
    prisma.user.update.mockResolvedValue({});
    const res = await api("post", "/api/testimonials", as(USER, "seeker")).send({ quote: "Booking was quick and the hostel was exactly as shown.", rating: 5 });
    expect(res.status).toBe(201);
    expect(prisma.testimonial.create.mock.calls[0][0].data).toEqual({ userId: USER, quote: "Booking was quick and the hostel was exactly as shown.", rating: 5 });
    expect(prisma.user.update).toHaveBeenCalled();
  });

  test("a second one inside the same week is refused", async () => {
    prisma.user.findUnique.mockResolvedValue({ testimonialSnoozedUntil: new Date(now + 86400000), isSuspended: false });
    const res = await api("post", "/api/testimonials", as(USER, "seeker")).send({ quote: "x".repeat(30), rating: 4 });
    expect(res.status).toBe(429);
    expect(prisma.testimonial.create).not.toHaveBeenCalled();
  });

  test.each([
    [{ quote: "too short", rating: 5 }],
    [{ quote: "x".repeat(401), rating: 5 }],
    [{ quote: "x".repeat(30), rating: 6 }],
    [{ quote: "x".repeat(30), rating: 0 }],
    [{ quote: "x".repeat(30), rating: "5" }],
    [{ quote: "x".repeat(30), rating: 5, status: "approved" }],
  ])("rejects bad input %#", async (body) => {
    prisma.user.findUnique.mockResolvedValue({ testimonialSnoozedUntil: null, isSuspended: false });
    prisma.testimonial.create.mockResolvedValue({ id: TESTI });
    prisma.user.update.mockResolvedValue({});
    const res = await api("post", "/api/testimonials", as(USER, "seeker")).send(body);
    if (body.status) {
      // Extra fields are ignored: the new row is always pending (default) and the status is never taken from the user.
      expect(prisma.testimonial.create.mock.calls[0][0].data.status).toBeUndefined();
    } else {
      expect(res.status).toBe(400);
      expect(prisma.testimonial.create).not.toHaveBeenCalled();
    }
  });
});

describe("admin moderation", () => {
  test("non-admins cannot list or approve", async () => {
    expect((await api("get", "/api/admin/testimonials", as(USER, "seeker"))).status).toBe(403);
    expect((await api("patch", `/api/admin/testimonials/${TESTI}`, as(USER, "seeker")).send({ status: "approved" })).status).toBe(403);
    expect(prisma.testimonial.update).not.toHaveBeenCalled();
  });

  test("an admin can approve, and it is audit-logged", async () => {
    prisma.testimonial.findUnique.mockResolvedValue({ id: TESTI });
    prisma.testimonial.update.mockResolvedValue({ id: TESTI, status: "approved" });
    const res = await api("patch", `/api/admin/testimonials/${TESTI}`, as(ADMIN, "admin")).send({ status: "approved" });
    expect(res.status).toBe(200);
    expect(prisma.testimonial.update.mock.calls[0][0].data).toMatchObject({ status: "approved", reviewedBy: ADMIN });
    expect(prisma.auditLog.create).toHaveBeenCalled();
  });

  test("invalid status and unknown id are refused", async () => {
    expect((await api("patch", `/api/admin/testimonials/${TESTI}`, as(ADMIN, "admin")).send({ status: "published" })).status).toBe(400);
    prisma.testimonial.findUnique.mockResolvedValue(null);
    expect((await api("patch", `/api/admin/testimonials/${TESTI}`, as(ADMIN, "admin")).send({ status: "approved" })).status).toBe(404);
    expect((await api("patch", "/api/admin/testimonials/not-a-uuid", as(ADMIN, "admin")).send({ status: "approved" })).status).toBe(404);
  });
});
