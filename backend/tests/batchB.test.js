// Batch B+C: calendar blocks + iCal, cancellation refunds, owner stats,
// viewing requests, messaging, search filters.
const request = require("supertest");
const prisma = require("../src/config/prisma");
const app = require("../src/app");
const { signAccessToken } = require("../src/utils/jwt");
const { refundFraction, refundAmount } = require("../src/utils/cancellation");
const { buildIcs } = require("../src/utils/ics");
const { hasConflictingBooking } = require("../src/controllers/bookings.controller");

jest.mock("@prisma/client", () => ({ Prisma: { TransactionIsolationLevel: { Serializable: "Serializable" } } }));
jest.mock("../src/utils/notify", () => ({ bookingEvent: jest.fn(), viewingEvent: jest.fn(), newMessageEvent: jest.fn() }));

const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";
const now = Date.now();
const id = (n) => `${String(n).repeat(8)}-${String(n).repeat(4)}-4${String(n).repeat(3)}-8${String(n).repeat(3)}-${String(n).repeat(12)}`;
const GUEST = id(1), OWNER = id(2), OTHER = id(4), LISTING = id(5), CONV = id(6), VIEW = id(7);
function as(userId, role) {
  prisma.session.findUnique.mockResolvedValue({
    id: "sess-b", revokedAt: null, expiresAt: new Date(now + 86400000), lastUsedAt: new Date(now),
    createdAt: new Date(now - 3600000), reauthAt: null, deviceKey: "web:chrome:windows",
    user: { id: userId, role, phoneNumber: "0244000000", isSuspended: false },
  });
  return `Bearer ${signAccessToken({ id: userId, role, phoneNumber: "0244000000" }, "sess-b")}`;
}
const api = (method, path, auth) => {
  const r = request(app)[method](path).set("User-Agent", UA).set("X-Requested-With", "rooma");
  return auth ? r.set("Authorization", auth) : r;
};
beforeEach(() => jest.clearAllMocks());
const day = (n) => new Date(now + n * 86400000);

describe("cancellation policies", () => {
  it("flexible: full refund a day or more ahead, none after", () => {
    expect(refundFraction("flexible", day(2))).toBe(1);
    expect(refundFraction("flexible", day(0.5))).toBe(0);
  });
  it("moderate: full at 5+ days, half at 1+ day, none after", () => {
    expect(refundFraction("moderate", day(6))).toBe(1);
    expect(refundFraction("moderate", day(3))).toBe(0.5);
    expect(refundFraction("moderate", day(0.2))).toBe(0);
  });
  it("strict: half at 7+ days, none after", () => {
    expect(refundFraction("strict", day(8))).toBe(0.5);
    expect(refundFraction("strict", day(6))).toBe(0);
  });
  it("amounts are rounded to pesewas", () => expect(refundAmount("moderate", day(3), "100.55")).toBe(50.28));
  it("an unknown policy behaves like moderate", () => expect(refundFraction("???", day(6))).toBe(1));
  it("a paid cancellation inside the no-refund window records no refund", async () => {
    prisma.booking.findUnique.mockResolvedValue({ id: id(9), userId: GUEST, status: "confirmed", listingId: LISTING, checkIn: day(0.2), listing: { cancellationPolicy: "strict" } });
    prisma.payment.findFirst.mockResolvedValue({ id: id(8), status: "successful", amount: "300" });
    prisma.booking.updateMany.mockResolvedValue({ count: 1 });
    const res = await api("patch", `/api/bookings/${id(9)}/cancel`, as(GUEST, "seeker"));
    expect(res.status).toBe(200);
    expect(prisma.booking.updateMany.mock.calls[0][0].data).toMatchObject({ refundAmount: 0, refundStatus: "none" });
  });
  it("only admins can mark a refund processed", async () => {
    expect((await api("patch", `/api/admin/bookings/${id(9)}/refund`, as(GUEST, "seeker"))).status).toBe(403);
    prisma.booking.updateMany.mockResolvedValue({ count: 1 });
    prisma.payment.updateMany.mockResolvedValue({ count: 1 });
    expect((await api("patch", `/api/admin/bookings/${id(9)}/refund`, as(id(3), "admin"))).status).toBe(200);
  });
});

describe("blocked dates", () => {
  it("a closed period is a booking conflict", async () => {
    const tx = { listingBlock: { count: jest.fn().mockResolvedValue(1) }, booking: { findMany: jest.fn().mockResolvedValue([]) } };
    expect(await hasConflictingBooking(tx, { listingId: LISTING, checkIn: day(3), checkOut: day(5) })).toBe(true);
  });
  it("no block and no booking means free", async () => {
    const tx = { listingBlock: { count: jest.fn().mockResolvedValue(0) }, booking: { findMany: jest.fn().mockResolvedValue([]) } };
    expect(await hasConflictingBooking(tx, { listingId: LISTING, checkIn: day(3), checkOut: day(5) })).toBe(false);
  });
  it("owner adds a block; a stranger can't; bad ranges are refused", async () => {
    prisma.listing.findUnique.mockResolvedValue({ id: LISTING, ownerId: OWNER });
    prisma.listingBlock.count.mockResolvedValue(0);
    prisma.listingBlock.create.mockResolvedValue({ id: id(8) });
    const body = { startDate: "2027-01-10", endDate: "2027-01-12" };
    expect((await api("post", `/api/listings/${LISTING}/blocks`, as(OWNER, "landlord")).send(body)).status).toBe(201);
    expect((await api("post", `/api/listings/${LISTING}/blocks`, as(OTHER, "landlord")).send(body)).status).toBe(403);
    expect((await api("post", `/api/listings/${LISTING}/blocks`, as(OWNER, "landlord")).send({ startDate: "2027-01-12", endDate: "2027-01-10" })).status).toBe(400);
    expect((await api("post", `/api/listings/${LISTING}/blocks`, as(GUEST, "seeker")).send(body)).status).toBe(403);
  });
  it("public availability lists dates only, never who booked", async () => {
    prisma.listing.findUnique.mockResolvedValue({ id: LISTING, status: "active", cancellationPolicy: "strict" });
    prisma.listingBlock.findMany.mockResolvedValue([{ startDate: day(5), endDate: day(6) }]);
    prisma.booking.findMany.mockResolvedValue([{ checkIn: day(10), checkOut: day(12), userId: GUEST }]);
    const res = await api("get", `/api/listings/${LISTING}/availability`);
    expect(res.status).toBe(200);
    expect(res.body.unavailable).toHaveLength(2);
    expect(JSON.stringify(res.body)).not.toContain(GUEST);
  });
});

describe("iCal feed", () => {
  it("builds valid, folded, escaped calendar text", () => {
    const ics = buildIcs("Rooma: A, B; C", [{ uid: "x", start: "2027-01-10", end: "2027-01-12", summary: "Reserved (closed)" }]);
    expect(ics).toMatch(/^BEGIN:VCALENDAR\r\n/);
    expect(ics).toContain("DTSTART;VALUE=DATE:20270110");
    expect(ics).toContain("DTEND;VALUE=DATE:20270113"); // inclusive end becomes exclusive
    expect(ics).toContain("X-WR-CALNAME:Rooma: A\\, B\; C");
    expect(ics.trim().endsWith("END:VCALENDAR")).toBe(true);
  });
  it("needs the right token; wrong or missing token is a 404", async () => {
    prisma.listing.findUnique.mockResolvedValue({ id: LISTING, title: "T", calendarToken: "secret-token-value" });
    expect((await api("get", `/api/listings/${LISTING}/calendar.ics?token=nope`)).status).toBe(404);
    expect((await api("get", `/api/listings/${LISTING}/calendar.ics`)).status).toBe(404);
    prisma.listingBlock.findMany.mockResolvedValue([]);
    prisma.booking.findMany.mockResolvedValue([{ id: id(9), checkIn: day(1), checkOut: day(3), userId: GUEST }]);
    const ok = await api("get", `/api/listings/${LISTING}/calendar.ics?token=secret-token-value`);
    expect(ok.status).toBe(200);
    expect(ok.headers["content-type"]).toMatch(/text\/calendar/);
    expect(ok.text).toContain("Reserved (Rooma booking)");
    expect(ok.text).not.toContain(GUEST);
  });
  it("a listing with no token set never serves a feed", async () => {
    prisma.listing.findUnique.mockResolvedValue({ id: LISTING, title: "T", calendarToken: null });
    expect((await api("get", `/api/listings/${LISTING}/calendar.ics?token=`)).status).toBe(404);
  });
  it("public listing responses never contain the calendar token", async () => {
    prisma.listing.findUnique.mockResolvedValue({ id: LISTING, status: "active", ownerId: OWNER, calendarToken: "secret-token-value", media: [], documents: [], owner: { id: OWNER } });
    const res = await api("get", `/api/listings/${LISTING}`);
    expect(res.status).toBe(200);
    expect(JSON.stringify(res.body)).not.toContain("secret-token-value");
  });
});

describe("owner dashboard numbers", () => {
  it("is for providers only", async () => {
    expect((await api("get", "/api/owner/stats", as(GUEST, "seeker"))).status).toBe(403);
    expect((await api("get", "/api/owner/stats")).status).toBe(401);
  });
  it("adds up views, bookings and net earnings per listing", async () => {
    prisma.listing.findMany.mockResolvedValue([{ id: LISTING, title: "T", type: "hotel", status: "active", viewCount: 40, averageRating: "4.5", ratingCount: 2 }]);
    prisma.booking.groupBy = jest.fn().mockResolvedValue([{ listingId: LISTING, status: "pending", _count: { _all: 1 } }, { listingId: LISTING, status: "confirmed", _count: { _all: 2 } }]);
    prisma.payment.groupBy = jest.fn().mockResolvedValue([{ bookingId: id(9), _sum: { netAmount: "180.50" } }]);
    prisma.viewingRequest.count.mockResolvedValue(3);
    prisma.booking.findMany.mockResolvedValue([{ id: id(9), listingId: LISTING }]);
    const res = await api("get", "/api/owner/stats", as(OWNER, "institution"));
    expect(res.status).toBe(200);
    expect(res.body.totals).toMatchObject({ views: 40, pendingRequests: 1, confirmed: 2, earned: 180.5, pendingViewings: 3 });
  });
});

describe("viewing requests", () => {
  const future = new Date(now + 3 * 86400000).toISOString();
  it("seekers can ask to view a sale or rental; hotels are refused", async () => {
    prisma.listing.findUnique.mockResolvedValue({ id: LISTING, ownerId: OWNER, status: "active", type: "sale", title: "House" });
    prisma.viewingRequest.count.mockResolvedValue(0);
    prisma.viewingRequest.create.mockResolvedValue({ id: VIEW, userId: GUEST, preferredDate: future });
    expect((await api("post", `/api/listings/${LISTING}/viewings`, as(GUEST, "seeker")).send({ preferredDate: future })).status).toBe(201);
    prisma.listing.findUnique.mockResolvedValue({ id: LISTING, ownerId: OWNER, status: "active", type: "hotel" });
    expect((await api("post", `/api/listings/${LISTING}/viewings`, as(GUEST, "seeker")).send({ preferredDate: future })).status).toBe(400);
  });
  it("providers can't request viewings; past dates are refused; login is needed", async () => {
    expect((await api("post", `/api/listings/${LISTING}/viewings`, as(OWNER, "real_estate")).send({ preferredDate: future })).status).toBe(403);
    expect((await api("post", `/api/listings/${LISTING}/viewings`, as(GUEST, "seeker")).send({ preferredDate: "2020-01-01" })).status).toBe(400);
    expect((await api("post", `/api/listings/${LISTING}/viewings`).send({ preferredDate: future })).status).toBe(401);
  });
  it("only the listing's owner answers, and only once", async () => {
    prisma.viewingRequest.findUnique.mockResolvedValue({ id: VIEW, status: "pending", userId: GUEST, listing: { ownerId: OWNER, title: "House" } });
    expect((await api("patch", `/api/viewings/${VIEW}`, as(OTHER, "real_estate")).send({ status: "confirmed" })).status).toBe(403);
    prisma.viewingRequest.updateMany.mockResolvedValue({ count: 1 });
    expect((await api("patch", `/api/viewings/${VIEW}`, as(OWNER, "real_estate")).send({ status: "confirmed" })).status).toBe(200);
    prisma.viewingRequest.updateMany.mockResolvedValue({ count: 0 });
    expect((await api("patch", `/api/viewings/${VIEW}`, as(OWNER, "real_estate")).send({ status: "declined" })).status).toBe(409);
  });
});

describe("messaging", () => {
  it("a seeker starts a chat; you can't message your own listing", async () => {
    prisma.listing.findUnique.mockResolvedValue({ id: LISTING, ownerId: OWNER, status: "active", title: "T" });
    prisma.conversation.upsert.mockResolvedValue({ id: CONV });
    prisma.message.create.mockResolvedValue({ id: id(8) });
    prisma.user.findUnique.mockResolvedValue({ fullName: "Ama Mensah" });
    expect((await api("post", `/api/listings/${LISTING}/conversations`, as(GUEST, "seeker")).send({ body: "Is it available?" })).status).toBe(201);
    expect((await api("post", `/api/listings/${LISTING}/conversations`, as(GUEST, "seeker")).send({ body: "   " })).status).toBe(400);
    expect((await api("post", `/api/listings/${LISTING}/conversations`, as(GUEST, "seeker")).send({ body: "x".repeat(1001) })).status).toBe(400);
  });
  it("only the two people in a conversation can read or write it", async () => {
    prisma.conversation.findUnique.mockResolvedValue({ id: CONV, seekerId: GUEST, ownerId: OWNER, listing: { id: LISTING, title: "T" } });
    expect((await api("get", `/api/conversations/${CONV}/messages`, as(OTHER, "seeker"))).status).toBe(404);
    expect((await api("post", `/api/conversations/${CONV}/messages`, as(OTHER, "landlord")).send({ body: "hi" })).status).toBe(404);
    prisma.message.updateMany.mockResolvedValue({ count: 1 });
    prisma.message.findMany.mockResolvedValue([{ id: id(8), body: "Hello", createdAt: new Date(), senderId: GUEST }]);
    const ok = await api("get", `/api/conversations/${CONV}/messages`, as(OWNER, "landlord"));
    expect(ok.status).toBe(200);
    expect(ok.body.messages[0]).toEqual(expect.objectContaining({ body: "Hello", mine: false }));
    expect(JSON.stringify(ok.body)).not.toContain(GUEST);
  });
  it("sending needs a login and a real message", async () => {
    expect((await api("post", `/api/conversations/${CONV}/messages`).send({ body: "hi" })).status).toBe(401);
  });
  it("the list shows first name + initial only", async () => {
    prisma.conversation.findMany.mockResolvedValue([{ id: CONV, seekerId: GUEST, ownerId: OWNER, lastMessageAt: new Date(), listing: { id: LISTING, title: "T" }, seeker: { fullName: "Ama Serwaa Mensah" }, owner: { fullName: "Kofi Boateng Owusu" }, messages: [{ body: "Hi there" }], _count: { messages: 2 } }]);
    const res = await api("get", "/api/conversations", as(OWNER, "landlord"));
    expect(res.body[0]).toMatchObject({ other: "Ama M.", unread: 2, lastMessage: "Hi there" });
  });
});

describe("search filters", () => {
  it("passes amenities, rating, bedrooms and sort to the database", async () => {
    prisma.listing.findMany.mockResolvedValue([]);
    const res = await api("get", "/api/listings?type=hotel&amenities=WiFi,Pool&minRating=4&sort=price_asc");
    expect(res.status).toBe(200);
    const q = prisma.listing.findMany.mock.calls[0][0];
    expect(q.where.hotelDetails).toEqual({ amenities: { hasEvery: ["WiFi", "Pool"] } });
    expect(q.where.averageRating).toEqual({ gte: 4 });
    expect(q.orderBy).toEqual({ price: "asc" });
  });
  it("rejects nonsense filter values", async () => {
    expect((await api("get", "/api/listings?sort=drop_table")).status).toBe(400);
    expect((await api("get", "/api/listings?minRating=9")).status).toBe(400);
  });
});
