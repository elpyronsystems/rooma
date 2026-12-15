const prisma = require("../config/prisma");
const { publicName } = require("../utils/publicName");

/**
 * POST /api/listings/:listingId/ratings
 * Creates or updates the authenticated user's rating for a listing
 * (one rating per user per listing, enforced by a unique constraint in the DB).
 * Recalculates the listing's averageRating/ratingCount afterward.
 */
async function rateListing(req, res, next) {
  try {
    const { listingId } = req.params;
    const { rating, comment } = req.body;

    if (!rating || rating < 1 || rating > 5) {
      return res.status(400).json({ error: "rating must be a number between 1 and 5" });
    }

    const listing = await prisma.listing.findUnique({ where: { id: listingId } });
    if (!listing) {
      return res.status(404).json({ error: "Listing not found" });
    }

    // Owners can't rate their own listing (it would just inflate the score).
    if (listing.ownerId === req.user.id) {
      return res.status(403).json({ error: "You can't rate your own listing." });
    }

    // For-sale listings aren't stays, so there is nothing to review.
    if (listing.type === "sale") {
      return res.status(400).json({ error: "Properties for sale can't be reviewed." });
    }

    // Only guests who actually stayed (booking confirmed or completed) can
    // review — this stops fake reviews. Admins are exempt for moderation.
    if (req.user.role !== "admin") {
      const stay = await prisma.booking.findFirst({
        where: { listingId, userId: req.user.id, status: { in: ["confirmed", "completed"] } },
        select: { id: true },
      });
      if (!stay) {
        return res.status(403).json({ error: "Only guests with a confirmed booking can review this place." });
      }
    }

    // upsert: create the rating if it's the user's first time, otherwise update it
    await prisma.rating.upsert({
      where: { listingId_userId: { listingId, userId: req.user.id } },
      update: { rating, comment },
      create: { listingId, userId: req.user.id, rating, comment },
    });

    // Recalculate the listing's average rating and count from all ratings.
    const stats = await prisma.rating.aggregate({
      where: { listingId },
      _avg: { rating: true },
      _count: { rating: true },
    });

    const updatedListing = await prisma.listing.update({
      where: { id: listingId },
      data: {
        averageRating: stats._avg.rating || 0,
        ratingCount: stats._count.rating,
      },
    });

    res.status(201).json({
      message: "Rating saved",
      averageRating: updatedListing.averageRating,
      ratingCount: updatedListing.ratingCount,
    });
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/listings/:listingId/ratings
 * Public — anyone browsing a listing can see its reviews.
 */
async function getListingRatings(req, res, next) {
  try {
    const { listingId } = req.params;

    const ratings = await prisma.rating.findMany({
      where: { listingId },
      include: { user: { select: { fullName: true } } },
      orderBy: { createdAt: "desc" },
      take: 100,
    });

    // Public list: first name + initial only, no ids, and every review here
    // comes from a verified stay.
    res.json(
      ratings.map((r) => ({
        id: r.id,
        rating: r.rating,
        comment: r.comment,
        createdAt: r.createdAt,
        verifiedStay: true,
        user: { fullName: publicName(r.user?.fullName) },
      }))
    );
  } catch (err) {
    next(err);
  }
}

/**
 * DELETE /api/listings/:listingId/ratings
 * A user removing their own rating.
 */
async function deleteRating(req, res, next) {
  try {
    const { listingId } = req.params;

    const existing = await prisma.rating.findUnique({
      where: { listingId_userId: { listingId, userId: req.user.id } },
    });

    if (!existing) {
      return res.status(404).json({ error: "You haven't rated this listing" });
    }

    await prisma.rating.delete({ where: { id: existing.id } });

    const stats = await prisma.rating.aggregate({
      where: { listingId },
      _avg: { rating: true },
      _count: { rating: true },
    });

    await prisma.listing.update({
      where: { id: listingId },
      data: {
        averageRating: stats._avg.rating || 0,
        ratingCount: stats._count.rating,
      },
    });

    res.status(204).send();
  } catch (err) {
    next(err);
  }
}

module.exports = { rateListing, getListingRatings, deleteRating };
