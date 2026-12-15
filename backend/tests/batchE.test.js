// Tourism listings: who can post, region/category search, per-person booking.
const request = require("supertest");
const prisma = require("../src/config/prisma");
const app = require("../src/app");
const { signAccessToken } = require("../src/utils/jwt");

jest.mock("@prisma/client", () => ({ Prisma: { TransactionIsolationLevel: { Serializable: "Serializable" } } }));
jest.mock("../src/utils/email", () => ({ sendEmail: jest.fn().mockResolvedValue({ sent: true }), sendOtpEmail: jest.fn() }));

const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";
const now = Date.now();
const id = (n) => `${String(n).repeat(8)}-${String(n).repeat(4)}-4${String(n).repeat(3)}-8${String(n).repeat(3)}-${String(n).repeat(12)}`;
const USER = id(1), LISTING = id(5);
function as(userId, role) {
  prisma.session.findUnique.mockResolvedValue({
    id: "sess-e", revokedAt: null, expiresAt: new Date(now + 86400000), lastUsedAt: new Date(now),
    createdAt: new Date(now - 3600000), reauthAt: null, deviceKey: "web:chrome:windows",
    user: { id: userId, role, phoneNumber: "0244000000", isSuspended: false },
  });
  return `Bearer ${signAccessToken({ id: userId, role, phoneNumber: "0244000000" }, "sess-e")}`;
}
const api = (method, path, auth) => {
  const r = request(app)[method](path).set("User-Agent", UA).set("X-Requested-With", "rooma");
  return auth ? r.set("Authorization", auth) : r;
};
const body = { type: "tourism", title: "Kakum canopy walk", price: 120, tourismDetails: { category: "park", region: "ghana", country: "Ghana", city: "Cape Coast", maxGuests: 10 } };
beforeEach(() => {
  jest.clearAllMocks(); prisma.user.findUnique.mockReset();
  prisma.user.findUnique.mockResolvedValue({ providerApprovedAt: new Date() });
  prisma.listing.create.mockImplementation(async ({ data }) => ({ id: LISTING, ...data }));
  prisma.listing.findMany.mockResolvedValue([]);
});

describe("posting tourism listings", () => {
  it("a tourism operator can post a tourism listing with details", async () => {
    const res = await api("post", "/api/listings", as(USER, "tourism_operator")).send(body);
    expect(res.status).toBe(201);
    expect(prisma.listing.create.mock.calls[0][0].data.tourismDetails.create.region).toBe("ghana");
  });
  it("a hotel manager cannot post tourism", async () => {
    expect((await api("post", "/api/listings", as(USER, "hotel_manager")).send(body)).status).toBe(403);
  });
  it("a tourism operator cannot post a hostel", async () => {
    const res = await api("post", "/api/listings", as(USER, "tourism_operator")).send({ type: "hostel", title: "Some hostel", price: 100 });
    expect(res.status).toBe(403);
  });
  it("a seeker cannot post at all", async () => {
    expect((await api("post", "/api/listings", as(USER, "seeker")).send(body)).status).toBe(403);
  });
  it("an unknown region is refused", async () => {
    const bad = { ...body, tourismDetails: { region: "mars" } };
    expect((await api("post", "/api/listings", as(USER, "tourism_operator")).send(bad)).status).toBe(400);
  });
  it("an unapproved operator's listing waits for review", async () => {
    prisma.user.findUnique.mockResolvedValue({ providerApprovedAt: null });
    await api("post", "/api/listings", as(USER, "tourism_operator")).send(body);
    expect(prisma.listing.create.mock.calls[0][0].data.status).toBe("pending_review");
  });
});

describe("tourism search", () => {
  it("filters by region and category", async () => {
    const res = await api("get", "/api/listings?type=tourism&region=accra&category=beach");
    expect(res.status).toBe(200);
    const where = prisma.listing.findMany.mock.calls[0][0].where;
    expect(where.type).toBe("tourism");
    expect(where.tourismDetails).toEqual({ region: "accra", category: "beach" });
  });
  it("refuses an unknown region", async () => {
    expect((await api("get", "/api/listings?type=tourism&region=mars")).status).toBe(400);
  });
});

describe("tourism booking", () => {
  it("charges the listed price per guest", async () => {
    prisma.booking.count.mockResolvedValue(0);
    prisma.listing.findUnique.mockResolvedValue({ id: LISTING, ownerId: id(2), type: "tourism", status: "active", price: "120.00", currency: "GHS", studentsOnly: false });
    prisma.booking.create.mockImplementation(async ({ data }) => ({ id: id(7), ...data }));
    prisma.$transaction.mockImplementation(async (fn) => fn(prisma));
    const res = await api("post", "/api/bookings", as(USER, "seeker")).send({ listingId: LISTING, guests: 3, checkIn: "2027-01-10" });
    expect(res.status).toBe(201);
    expect(prisma.booking.create.mock.calls[0][0].data.totalAmount).toBe("360.00");
  });
  it("refuses to book a sample place", async () => {
    prisma.booking.count.mockResolvedValue(0);
    prisma.$transaction.mockImplementation(async (fn) => fn(prisma));
    prisma.listing.findUnique.mockResolvedValue({ id: LISTING, ownerId: id(2), type: "tourism", status: "active", price: "120.00", currency: "GHS", studentsOnly: false });
    prisma.user.findUnique.mockResolvedValue({ email: "sample-tourism@rooma.invalid" });
    const res = await api("post", "/api/bookings", as(USER, "seeker")).send({ listingId: LISTING, guests: 1 });
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/sample place/);
    expect(prisma.booking.create).not.toHaveBeenCalled();
  });
});
