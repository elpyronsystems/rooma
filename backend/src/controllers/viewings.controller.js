const prisma = require("../config/prisma");
const { viewingEvent } = require("../utils/notify");

/** POST /api/listings/:listingId/viewings  (seeker) */
async function requestViewing(req, res, next) {
  try {
    const listing = await prisma.listing.findUnique({ where: { id: req.params.listingId } });
    if (!listing || listing.status !== "active") return res.status(404).json({ error: "Listing not found" });
    if (!["sale", "rental"].includes(listing.type)) return res.status(400).json({ error: "Viewings are for properties for sale or rent. Please book this one instead." });
    if (listing.ownerId === req.user.id) return res.status(403).json({ error: "You can't book a viewing of your own listing." });
    const open = await prisma.viewingRequest.count({ where: { listingId: listing.id, userId: req.user.id, status: "pending" } });
    if (open >= 2) return res.status(429).json({ error: "You already have viewing requests waiting for this property." });
    const viewing = await prisma.viewingRequest.create({
      data: { listingId: listing.id, userId: req.user.id, preferredDate: new Date(req.body.preferredDate), note: req.body.note || null },
    });
    viewingEvent("requested", viewing, listing);
    res.status(201).json(viewing);
  } catch (err) { next(err); }
}

/** GET /api/viewings/mine: viewings I asked for. */
async function myViewings(req, res, next) {
  try {
    const rows = await prisma.viewingRequest.findMany({
      where: { userId: req.user.id }, orderBy: { createdAt: "desc" }, take: 100,
      include: { listing: { select: { id: true, title: true, address: true, type: true } } },
    });
    res.json(rows);
  } catch (err) { next(err); }
}

/** GET /api/viewings/owner: viewings asked of my listings. */
async function ownerViewings(req, res, next) {
  try {
    const rows = await prisma.viewingRequest.findMany({
      where: { listing: { ownerId: req.user.id } }, orderBy: { createdAt: "desc" }, take: 200,
      include: { listing: { select: { id: true, title: true, address: true, type: true } }, user: { select: { fullName: true, phoneNumber: true } } },
    });
    res.json(rows);
  } catch (err) { next(err); }
}

/** PATCH /api/viewings/:id  (listing owner) */
async function reviewViewing(req, res, next) {
  try {
    const v = await prisma.viewingRequest.findUnique({ where: { id: req.params.id }, include: { listing: true } });
    if (!v) return res.status(404).json({ error: "Viewing not found" });
    if (v.listing.ownerId !== req.user.id && req.user.role !== "admin") return res.status(403).json({ error: "Only the listing owner can answer this request" });
    const moved = await prisma.viewingRequest.updateMany({ where: { id: v.id, status: "pending" }, data: { status: req.body.status } });
    if (moved.count !== 1) return res.status(409).json({ error: `This request is already ${v.status}.` });
    viewingEvent(req.body.status, v, v.listing);
    res.json({ id: v.id, status: req.body.status });
  } catch (err) { next(err); }
}

module.exports = { requestViewing, myViewings, ownerViewings, reviewViewing };
