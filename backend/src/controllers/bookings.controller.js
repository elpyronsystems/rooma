const { Prisma } = require("@prisma/client");
const prisma = require("../config/prisma");
const { canAccessListing } = require("../utils/studentAccess");
const { recordAudit } = require("../utils/audit");
const { bookingEvent } = require("../utils/notify");
const { refundAmount } = require("../utils/cancellation");
const { SAMPLE_OWNER_EMAIL } = require("../utils/sample");

/**
 * Checks whether the requested date range overlaps with any existing
 * pending/confirmed booking for the same listing (and same room type,
 * when one is specified). Two ranges overlap when:
 *   existing.checkIn < new.checkOut  AND  existing.checkOut > new.checkIn
 *
 * For room-type bookings (hotels), a room type can have multiple units
 * available (roomType.quantityAvailable), so overlap alone isn't a
 * conflict, only when overlapping bookings already fill every unit.
 * For everything else (single-unit rentals/hostels/sales), any overlap
 * is a conflict.
 */
async function hasConflictingBooking(tx, { listingId, roomTypeId, checkIn, checkOut }) {
  if (!checkIn || !checkOut) {
    // Listings without check-in/out dates (e.g. a straightforward sale
    // enquiry) have nothing to conflict on.
    return false;
  }

  // Dates the owner has closed always conflict, whatever the room type.
  if (tx.listingBlock) {
    const blocked = await tx.listingBlock.count({
      where: { listingId, startDate: { lt: checkOut }, endDate: { gte: checkIn } },
    });
    if (blocked > 0) return true;
  }

  const overlapping = await tx.booking.findMany({
    where: {
      listingId,
      roomTypeId: roomTypeId || null,
      status: { in: ["pending", "confirmed"] },
      checkIn: { lt: checkOut },
      checkOut: { gt: checkIn },
    },
  });

  if (roomTypeId) {
    const roomType = await tx.roomType.findUnique({ where: { id: roomTypeId } });
    if (!roomType) return true; // treat a missing/invalid room type as a conflict, caller will 404 separately
    return overlapping.length >= roomType.quantityAvailable;
  }

  // Single-unit listing (rental/hostel bed/sale), any overlap at all is a conflict.
  return overlapping.length > 0;
}

/**
 * POST /api/bookings
 * Seeker creates a booking request, starts as "pending" until the
 * manager/landlord confirms it (per the roadmap's requirement).
 *
 * Runs the conflict check and the insert inside a single serializable
 * transaction so two near-simultaneous requests for the same dates can't
 * both slip through the availability check before either one commits.
 */
const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_PENDING_PER_USER = 5;

function httpError(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}

/**
 * The price is always worked out here from the listing's own prices,
 * never taken from the request. Otherwise a seeker could send any
 * totalAmount (e.g. GH₵1) and later pay exactly that. Mirrors the rules
 * the booking panel shows: hotels charge room price × nights, everything
 * else charges the listed price once.
 */
async function computeBookingPrice(tx, listing, { roomTypeId, checkIn, checkOut, guests }) {
  let unitPrice = listing.price;
  if (roomTypeId) {
    const roomType = await tx.roomType.findUnique({ where: { id: roomTypeId } });
    if (!roomType || roomType.listingId !== listing.id) {
      throw httpError(400, "That room type doesn't belong to this listing.");
    }
    unitPrice = roomType.pricePerNight;
  }

  // Work in pesewas (integers) to avoid floating-point rounding.
  const unitPesewas = Math.round(Number(unitPrice) * 100);
  if (!Number.isFinite(unitPesewas) || unitPesewas <= 0) {
    throw httpError(400, "This listing doesn't have a valid price yet.");
  }

  if (listing.type === "tourism") {
    // Tourism is priced per person.
    const people = Math.min(Math.max(Number(guests) || 1, 1), 100);
    const max = (await tx.tourismDetails?.findUnique?.({ where: { listingId: listing.id } }))?.maxGuests;
    if (max && people > max) throw httpError(400, `This experience takes up to ${max} guests.`);
    return ((unitPesewas * people) / 100).toFixed(2);
  }

  if (listing.type !== "hotel") {
    return (unitPesewas / 100).toFixed(2);
  }

  if (!checkIn || !checkOut) {
    throw httpError(400, "Select both check-in and check-out dates.");
  }
  const nights = Math.round((checkOut.getTime() - checkIn.getTime()) / DAY_MS);
  if (nights < 1) {
    throw httpError(400, "Check-out must be at least one night after check-in.");
  }
  return ((unitPesewas * nights) / 100).toFixed(2);
}

async function createBooking(req, res, next) {
  try {
    const { listingId, roomTypeId, checkIn, checkOut, guests } = req.body;
    const checkInDate = checkIn ? new Date(checkIn) : undefined;
    const checkOutDate = checkOut ? new Date(checkOut) : undefined;

    // A seeker can't hold dates on dozens of listings at once.
    const openRequests = await prisma.booking.count({ where: { userId: req.user.id, status: "pending" } });
    if (openRequests >= MAX_PENDING_PER_USER) {
      return res.status(429).json({
        error: `You already have ${MAX_PENDING_PER_USER} booking requests waiting for a reply. Wait for those or cancel one first.`,
      });
    }

    const booking = await prisma.$transaction(
      async (tx) => {
        const listing = await tx.listing.findUnique({ where: { id: listingId } });
        if (!listing) {
          const err = new Error("Listing not found");
          err.status = 404;
          throw err;
        }

        if (listing.status && listing.status !== "active") {
          throw httpError(400, "This listing isn't open for bookings right now.");
        }
        if (!(await canAccessListing(listing, req.user))) {
          throw httpError(404, "Listing not found");
        }
        const owner = await tx.user?.findUnique?.({ where: { id: listing.ownerId }, select: { email: true } });
        if (owner?.email === SAMPLE_OWNER_EMAIL) {
          throw httpError(400, "This is a sample place to show how Rooma looks. Real places from tourism operators are coming soon.");
        }

        const totalAmount = await computeBookingPrice(tx, listing, {
          roomTypeId,
          checkIn: checkInDate,
          checkOut: checkOutDate,
          guests,
        });

        const conflict = await hasConflictingBooking(tx, {
          listingId,
          roomTypeId,
          checkIn: checkInDate,
          checkOut: checkOutDate,
        });

        if (conflict) {
          const err = new Error("These dates are no longer available for this listing.");
          err.status = 409;
          throw err;
        }

        return tx.booking.create({
          data: {
            listingId,
            roomTypeId,
            userId: req.user.id,
            checkIn: checkInDate,
            checkOut: checkOutDate,
            totalAmount,
            currency: listing.currency || "GHS",
            status: "pending",
          },
        });
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }
    );

    Promise.resolve(prisma.listing.findUnique({ where: { id: booking.listingId } }))
      .then((l) => l && bookingEvent("requested", booking, l))
      .catch(() => {});

    res.status(201).json(booking);
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/bookings/my
 * Returns the authenticated user's own booking requests (as a seeker),
 * newest first, with the listing's basic info attached for display.
 */
async function getMyBookings(req, res, next) {
  try {
    const bookings = await prisma.booking.findMany({
      where: { userId: req.user.id },
      include: {
        listing: { select: { id: true, title: true, address: true, type: true, currency: true, cancellationPolicy: true } },
        roomType: { select: { id: true, name: true } },
      },
      orderBy: { createdAt: "desc" },
    });

    res.json(bookings);
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/bookings/owner
 * Returns booking requests made against listings the authenticated user
 * owns, the data an owner's dashboard needs to confirm or reject
 * incoming requests. Naturally empty for a user who owns no listings.
 */
async function getOwnerBookings(req, res, next) {
  try {
    const bookings = await prisma.booking.findMany({
      where: { listing: { ownerId: req.user.id } },
      include: {
        listing: { select: { id: true, title: true, address: true, type: true, currency: true } },
        roomType: { select: { id: true, name: true } },
        user: { select: { id: true, fullName: true, phoneNumber: true } },
      },
      orderBy: { createdAt: "desc" },
    });

    res.json(bookings);
  } catch (err) {
    next(err);
  }
}

/**
 * PATCH /api/bookings/:id/confirm
 * Only the listing owner (landlord/hotel_manager) or an admin can confirm.
 */
async function confirmBooking(req, res, next) {
  try {
    const booking = await prisma.booking.findUnique({
      where: { id: req.params.id },
      include: { listing: true },
    });

    if (!booking) {
      return res.status(404).json({ error: "Booking not found" });
    }

    const isOwner = booking.listing.ownerId === req.user.id;
    const isAdmin = req.user.role === "admin";

    if (!isOwner && !isAdmin) {
      return res.status(403).json({ error: "Only the listing owner can confirm this booking" });
    }

    // Only a request still waiting for an answer can be confirmed. Without
    // this, a cancelled or rejected booking could be brought back to life.
    const moved = await prisma.booking.updateMany({
      where: { id: booking.id, status: "pending" },
      data: { status: "confirmed", confirmedBy: req.user.id, confirmedAt: new Date() },
    });
    if (moved.count !== 1) {
      return res.status(409).json({ error: `This booking is ${booking.status} and can no longer be confirmed.` });
    }
    const updated = await prisma.booking.findUnique({ where: { id: booking.id } });

    await recordAudit({
      actorId: req.user.id,
      action: "booking.confirmed",
      entityType: "booking",
      entityId: booking.id,
      metadata: { listingId: booking.listingId },
    });

    bookingEvent("confirmed", updated || booking, booking.listing);
    res.json(updated);
  } catch (err) {
    next(err);
  }
}

/**
 * PATCH /api/bookings/:id/reject
 * Same ownership rule as confirm, only the listing owner or an admin
 * can reject a pending booking request.
 */
async function rejectBooking(req, res, next) {
  try {
    const booking = await prisma.booking.findUnique({
      where: { id: req.params.id },
      include: { listing: true },
    });

    if (!booking) {
      return res.status(404).json({ error: "Booking not found" });
    }

    const isOwner = booking.listing.ownerId === req.user.id;
    const isAdmin = req.user.role === "admin";

    if (!isOwner && !isAdmin) {
      return res.status(403).json({ error: "Only the listing owner can reject this booking" });
    }

    // Only pending requests can be rejected: a confirmed (possibly paid)
    // booking can't be silently cancelled by the owner.
    const moved = await prisma.booking.updateMany({
      where: { id: booking.id, status: "pending" },
      data: { status: "rejected" },
    });
    if (moved.count !== 1) {
      return res.status(409).json({ error: `This booking is ${booking.status} and can no longer be rejected.` });
    }
    const updated = await prisma.booking.findUnique({ where: { id: booking.id } });

    await recordAudit({
      actorId: req.user.id,
      action: "booking.rejected",
      entityType: "booking",
      entityId: booking.id,
      metadata: { listingId: booking.listingId },
    });

    bookingEvent("rejected", updated || booking, booking.listing);
    res.json(updated);
  } catch (err) {
    next(err);
  }
}

/**
 * PATCH /api/bookings/:id/cancel
 * A seeker can cancel their own booking, but only while it's still
 * pending or confirmed, a rejected/completed/already-cancelled booking
 * has nothing left to cancel.
 */
async function cancelBooking(req, res, next) {
  try {
    const booking = await prisma.booking.findUnique({ where: { id: req.params.id }, include: { listing: true } });

    if (!booking) {
      return res.status(404).json({ error: "Booking not found" });
    }

    if (booking.userId !== req.user.id) {
      return res.status(403).json({ error: "You can only cancel your own bookings" });
    }

    if (!["pending", "confirmed"].includes(booking.status)) {
      return res.status(400).json({ error: `This booking is already ${booking.status} and can't be cancelled` });
    }

    // If money was paid, the listing's cancellation policy decides how much
    // comes back. Rooma records the refund as "pending"; an admin sends the
    // money back and marks it processed.
    const paid = await prisma.payment.findFirst({ where: { bookingId: booking.id, status: "successful" } });
    const refund = paid ? refundAmount(booking.listing?.cancellationPolicy, booking.checkIn, paid.amount) : 0;

    const moved = await prisma.booking.updateMany({
      where: { id: booking.id, status: { in: ["pending", "confirmed"] } },
      data: {
        status: "cancelled",
        cancelledAt: new Date(),
        ...(paid ? { refundAmount: refund, refundStatus: refund > 0 ? "pending" : "none" } : {}),
      },
    });
    if (moved.count !== 1) {
      return res.status(409).json({ error: "This booking can no longer be cancelled." });
    }
    const updated = await prisma.booking.findUnique({ where: { id: booking.id } });

    await recordAudit({
      actorId: req.user.id,
      action: "booking.cancelled",
      entityType: "booking",
      entityId: booking.id,
      metadata: { listingId: booking.listingId, paid: Boolean(paid), refund },
    });

    bookingEvent("cancelled", updated || booking, booking.listing, { refundAmount: refund });
    res.json(updated);
  } catch (err) {
    next(err);
  }
}

/**
 * PATCH /api/admin/bookings/:id/refund
 * An admin has sent the refund back to the guest (Paystack dashboard or
 * mobile money) and records that it is done.
 */
async function markRefundProcessed(req, res, next) {
  try {
    const moved = await prisma.booking.updateMany({
      where: { id: req.params.id, refundStatus: "pending" },
      data: { refundStatus: "processed" },
    });
    if (moved.count !== 1) return res.status(409).json({ error: "This booking has no pending refund." });
    await prisma.payment.updateMany({ where: { bookingId: req.params.id, status: "successful" }, data: { status: "refunded" } });
    await recordAudit({ actorId: req.user.id, action: "booking.refund_processed", entityType: "booking", entityId: req.params.id });
    res.json({ id: req.params.id, refundStatus: "processed" });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  createBooking,
  confirmBooking,
  rejectBooking,
  cancelBooking,
  markRefundProcessed,
  getMyBookings,
  getOwnerBookings,
  hasConflictingBooking,
};
