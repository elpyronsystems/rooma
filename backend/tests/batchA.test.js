// Batch A: verified-stay reviews, trust badges, report-a-listing.
const request = require("supertest");
const prisma = require("../src/config/prisma");
const app = require("../src/app");
const { signAccessToken } = require("../src/utils/jwt");
const { computeBadges } = require("../src/utils/badges");

jest.mock("@prisma/client", () => ({ Prisma: { TransactionIsolationLevel: { Serializable: "Serializable" } } }));

const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";
const now = Date.now();
const id = (n) => `${String(n).repeat(8)}-${String(n).repeat(4)}-4${String(n).repeat(3)}-8${String(n).repeat(3)}-${String(n).repeat(12)}`;
const GUEST = id(1), OWNER = id(2), ADMIN = id(3), LISTING = id(5), REPORT = id(7);

function as(userId, role) {
  prisma.session.findUnique.mockResolvedValue({
    id: "sess-a", revokedAt: null, expiresAt: new Date(now + 86400000), lastUsedAt: new Date(now),
    createdAt: new Date(now - 3600000), reauthAt: null, deviceKey: "web:chrome:windows",
    user: { id: userId, role, phoneNumber: "0244000000", isSuspended: false },
  });
  return `Bearer ${signAccessToken({ id: userId, role, phoneNumber: "0244000000" }, "sess-a")}`;
}
const api = (method, path, auth) => {
  const r = request(app)[method](path).set("User-Agent", UA).set("X-Requested-With", "rooma");
  return auth ? r.set("Authorization", auth) : r;
};
beforeEach(() => jest.clearAllMocks());

describe("reviews need a real stay", () => {
  it("a guest with no confirmed booking can't review", async () => {
    prisma.listing.findUnique.mockResolvedValue({ id: LISTING, ownerId: OWNER, type: "hotel" });
    prisma.booking.findFirst.mockResolvedValue(null);
    const res = await api("post", `/api/listings/${LISTING}/ratings`, as(GUEST, "seeker")).send({ rating: 5 });
    expect(res.status).toBe(403);
    expect(prisma.rating.upsert).not.toHaveBeenCalled();
  });
  it("a guest with a confirmed booking can review", async () => {
    prisma.listing.findUnique.mockResolvedValue({ id: LISTING, ownerId: OWNER, type: "hotel" });
    prisma.booking.findFirst.mockResolvedValue({ id: id(9) });
    prisma.rating.upsert.mockResolvedValue({});
    prisma.rating.aggregate.mockResolvedValue({ _avg: { rating: 5 }, _count: { rating: 1 } });
    prisma.listing.update.mockResolvedValue({ averageRating: 5, ratingCount: 1 });
    const res = await api("post", `/api/listings/${LISTING}/ratings`, as(GUEST, "seeker")).send({ rating: 5 });
    expect(res.status).toBe(201);
    expect(prisma.booking.findFirst.mock.calls[0][0].where.status.in).toEqual(["confirmed", "completed"]);
  });
  it("for-sale properties can't be reviewed", async () => {
    prisma.listing.findUnique.mockResolvedValue({ id: LISTING, ownerId: OWNER, type: "sale" });
    const res = await api("post", `/api/listings/${LISTING}/ratings`, as(GUEST, "seeker")).send({ rating: 5 });
    expect(res.status).toBe(400);
  });
  it("the public review list shows first name + initial only and no ids", async () => {
    prisma.rating.findMany.mockResolvedValue([
      { id: id(8), rating: 4, comment: "Nice", createdAt: new Date(), userId: GUEST, user: { fullName: "Ama Serwaa Mensah", phoneNumber: "0244" } },
    ]);
    const res = await api("get", `/api/listings/${LISTING}/ratings`);
    expect(res.status).toBe(200);
    expect(res.body[0].user).toEqual({ fullName: "Ama M." });
    expect(JSON.stringify(res.body)).not.toContain(GUEST);
    expect(res.body[0].verifiedStay).toBe(true);
  });
});

describe("badges", () => {
  const base = { ratingCount: 0, averageRating: 0, documents: [], owner: { role: "landlord", providerApprovedAt: null } };
  it("unapproved provider gets none", () => expect(computeBadges(base)).toEqual([]));
  it("approved provider gets Verified provider", () =>
    expect(computeBadges({ ...base, owner: { role: "landlord", providerApprovedAt: new Date() } })).toEqual(["verified_provider"]));
  it("verified papers add Documents verified", () =>
    expect(computeBadges({ ...base, documents: [{ verified: true }] })).toEqual(["documents_verified"]));
  it("approved institution gets Institution", () =>
    expect(computeBadges({ ...base, owner: { role: "institution", providerApprovedAt: new Date() } })).toEqual(["verified_provider", "institution"]));
  it("an unapproved institution does not", () =>
    expect(computeBadges({ ...base, owner: { role: "institution", providerApprovedAt: null } })).toEqual([]));
  it("top rated needs 3+ reviews and 4.5+", () => {
    expect(computeBadges({ ...base, ratingCount: 2, averageRating: 5 })).toEqual([]);
    expect(computeBadges({ ...base, ratingCount: 3, averageRating: "4.40" })).toEqual([]);
    expect(computeBadges({ ...base, ratingCount: 3, averageRating: "4.50" })).toEqual(["top_rated"]);
  });
  it("search results carry badges and never leak owner role / approval date", async () => {
    prisma.listing.findMany.mockResolvedValue([
      { id: LISTING, status: "active", media: [], ratingCount: 0, averageRating: 0, documents: [{ verified: true }],
        owner: { id: OWNER, fullName: "O", role: "institution", providerApprovedAt: new Date() } },
    ]);
    const res = await api("get", "/api/listings");
    expect(res.status).toBe(200);
    expect(res.body[0].badges).toEqual(["verified_provider", "documents_verified", "institution"]);
    expect(res.body[0].documents).toBeUndefined();
    expect(res.body[0].owner.role).toBeUndefined();
    expect(res.body[0].owner.providerApprovedAt).toBeUndefined();
  });
});

describe("report a listing", () => {
  it("needs a login", async () => {
    expect((await api("post", `/api/listings/${LISTING}/report`).send({ reason: "other" })).status).toBe(401);
  });
  it("rejects an unknown reason", async () => {
    expect((await api("post", `/api/listings/${LISTING}/report`, as(GUEST, "seeker")).send({ reason: "because" })).status).toBe(400);
  });
  it("owners can't report their own listing", async () => {
    prisma.listing.findUnique.mockResolvedValue({ id: LISTING, ownerId: OWNER, status: "active" });
    expect((await api("post", `/api/listings/${LISTING}/report`, as(OWNER, "landlord")).send({ reason: "other" })).status).toBe(403);
  });
  it("a signed-in user can report a live listing", async () => {
    prisma.listing.findUnique.mockResolvedValue({ id: LISTING, ownerId: OWNER, status: "active" });
    prisma.listingReport.upsert.mockResolvedValue({});
    const res = await api("post", `/api/listings/${LISTING}/report`, as(GUEST, "seeker")).send({ reason: "scam_or_fake", details: "Asked me to pay outside Rooma" });
    expect(res.status).toBe(201);
    expect(prisma.listingReport.upsert).toHaveBeenCalled();
  });
  it("only admins read or act on reports", async () => {
    expect((await api("get", "/api/admin/reports", as(GUEST, "seeker"))).status).toBe(403);
    expect((await api("patch", `/api/admin/reports/${REPORT}`, as(OWNER, "landlord")).send({ status: "resolved" })).status).toBe(403);
  });
  it("an admin can resolve a report and take the listing down", async () => {
    prisma.listingReport.findUnique.mockResolvedValue({ id: REPORT, listingId: LISTING });
    prisma.listingReport.update.mockResolvedValue({ id: REPORT, status: "resolved" });
    prisma.listing.update.mockResolvedValue({});
    const res = await api("patch", `/api/admin/reports/${REPORT}`, as(ADMIN, "admin")).send({ status: "resolved", takeDown: true });
    expect(res.status).toBe(200);
    expect(prisma.listing.update).toHaveBeenCalledWith({ where: { id: LISTING }, data: { status: "archived" } });
  });
});
