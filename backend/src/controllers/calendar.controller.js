const crypto = require("crypto");
const prisma = require("../config/prisma");
const { canAccessListing } = require("../utils/studentAccess");
const { buildIcs } = require("../utils/ics");
const { recordAudit } = require("../utils/audit");

async function ownListing(req, res) {
  const listing = await prisma.listing.findUnique({ where: { id: req.params.listingId } });
  if (!listing) { res.status(404).json({ error: "Listing not found" }); return null; }
  if (listing.ownerId !== req.user.id && req.user.role !== "admin") {
    res.status(403).json({ error: "Only the listing owner can manage its calendar" });
    return null;
  }
  return listing;
}

/**
 * GET /api/listings/:listingId/availability  (public)
 * Date ranges guests can't book: owner blocks and pending/confirmed bookings.
 * Only dates are returned, never who booked.
 */
async function getAvailability(req, res, next) {
  try {
    const listing = await prisma.listing.findUnique({ where: { id: req.params.listingId }, select: { id: true, status: true, cancellationPolicy: true, studentsOnly: true, ownerId: true } });
    if (!listing || listing.status !== "active" || !(await canAccessListing(listing, req.user))) return res.status(404).json({ error: "Listing not found" });
    const today = new Date(new Date().toISOString().slice(0, 10));
    const [blocks, bookings] = await Promise.all([
      prisma.listingBlock.findMany({ where: { listingId: listing.id, endDate: { gte: today } }, select: { startDate: true, endDate: true }, orderBy: { startDate: "asc" }, take: 200 }),
      prisma.booking.findMany({
        where: { listingId: listing.id, status: { in: ["pending", "confirmed"] }, checkOut: { gt: today }, roomTypeId: null },
        select: { checkIn: true, checkOut: true }, orderBy: { checkIn: "asc" }, take: 200,
      }),
    ]);
    res.json({
      cancellationPolicy: listing.cancellationPolicy,
      unavailable: [
        ...blocks.map((b) => ({ from: b.startDate, to: b.endDate, kind: "closed" })),
        ...bookings.filter((b) => b.checkIn && b.checkOut).map((b) => ({ from: b.checkIn, to: new Date(new Date(b.checkOut).getTime() - 86400000), kind: "booked" })),
      ],
    });
  } catch (err) { next(err); }
}

/** GET /api/listings/:listingId/blocks (owner) */
async function listBlocks(req, res, next) {
  try {
    const listing = await ownListing(req, res); if (!listing) return;
    const blocks = await prisma.listingBlock.findMany({ where: { listingId: listing.id }, orderBy: { startDate: "asc" }, take: 500 });
    res.json({ blocks, calendarToken: listing.calendarToken });
  } catch (err) { next(err); }
}

/** POST /api/listings/:listingId/blocks (owner) */
async function createBlock(req, res, next) {
  try {
    const listing = await ownListing(req, res); if (!listing) return;
    const count = await prisma.listingBlock.count({ where: { listingId: listing.id } });
    if (count >= 500) return res.status(400).json({ error: "Too many blocked periods. Remove old ones first." });
    const { startDate, endDate, note } = req.body;
    const block = await prisma.listingBlock.create({
      data: { listingId: listing.id, startDate: new Date(startDate), endDate: new Date(endDate), note: note || null },
    });
    res.status(201).json(block);
  } catch (err) { next(err); }
}

/** DELETE /api/listings/:listingId/blocks/:blockId (owner) */
async function deleteBlock(req, res, next) {
  try {
    const listing = await ownListing(req, res); if (!listing) return;
    const gone = await prisma.listingBlock.deleteMany({ where: { id: req.params.blockId, listingId: listing.id } });
    if (gone.count !== 1) return res.status(404).json({ error: "Blocked period not found" });
    res.status(204).send();
  } catch (err) { next(err); }
}

/** POST /api/listings/:listingId/calendar-token (owner): create or rotate the private feed link. */
async function rotateCalendarToken(req, res, next) {
  try {
    const listing = await ownListing(req, res); if (!listing) return;
    const token = crypto.randomBytes(24).toString("base64url");
    await prisma.listing.update({ where: { id: listing.id }, data: { calendarToken: token } });
    await recordAudit({ actorId: req.user.id, action: "listing.calendar_token_rotated", entityType: "listing", entityId: listing.id });
    res.json({ calendarToken: token });
  } catch (err) { next(err); }
}

/**
 * GET /api/listings/:listingId/calendar.ics?token=...
 * The private feed other calendar apps subscribe to. Anyone with the token
 * can read it, so it only ever contains dates marked "Reserved".
 */
async function icsFeed(req, res, next) {
  try {
    const token = String(req.query.token || "");
    const listing = await prisma.listing.findUnique({ where: { id: req.params.listingId }, select: { id: true, title: true, calendarToken: true } });
    const a = Buffer.from(token), b = Buffer.from(listing?.calendarToken || "");
    if (!listing || !listing.calendarToken || a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return res.status(404).json({ error: "Calendar not found" });
    }
    const [blocks, bookings] = await Promise.all([
      prisma.listingBlock.findMany({ where: { listingId: listing.id }, take: 1000 }),
      prisma.booking.findMany({ where: { listingId: listing.id, status: { in: ["pending", "confirmed"] }, checkIn: { not: null }, checkOut: { not: null } }, take: 1000 }),
    ]);
    const events = [
      ...blocks.map((x) => ({ uid: `block-${x.id}`, start: x.startDate, end: x.endDate, summary: "Reserved (closed)" })),
      ...bookings.map((x) => ({ uid: `booking-${x.id}`, start: x.checkIn, end: x.checkOut, endExclusive: true, summary: "Reserved (Rooma booking)" })),
    ];
    res.set("Content-Type", "text/calendar; charset=utf-8");
    res.set("Content-Disposition", 'inline; filename="rooma-availability.ics"');
    res.send(buildIcs(`Rooma: ${listing.title}`, events));
  } catch (err) { next(err); }
}

module.exports = { getAvailability, listBlocks, createBlock, deleteBlock, rotateCalendarToken, icsFeed };
