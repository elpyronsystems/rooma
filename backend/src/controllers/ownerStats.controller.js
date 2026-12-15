const prisma = require("../config/prisma");

/**
 * GET /api/owner/stats
 * The numbers a provider cares about: views, bookings, money, ratings.
 * Money is counted from successful payments only (net of Rooma's fee).
 */
async function getOwnerStats(req, res, next) {
  try {
    const listings = await prisma.listing.findMany({
      where: { ownerId: req.user.id },
      select: { id: true, title: true, type: true, status: true, viewCount: true, averageRating: true, ratingCount: true },
      take: 500,
    });
    const ids = listings.map((l) => l.id);
    if (ids.length === 0) return res.json({ totals: { listings: 0, views: 0, bookings: 0, confirmed: 0, earned: 0, pendingRequests: 0 }, listings: [] });

    const [bookings, payments, viewings] = await Promise.all([
      prisma.booking.groupBy({ by: ["listingId", "status"], where: { listingId: { in: ids } }, _count: { _all: true } }),
      prisma.payment.groupBy({ by: ["bookingId"], where: { status: "successful", booking: { listingId: { in: ids } } }, _sum: { netAmount: true } }),
      prisma.viewingRequest.count({ where: { listingId: { in: ids }, status: "pending" } }),
    ]);
    const bookingList = await prisma.booking.findMany({ where: { id: { in: payments.map((p) => p.bookingId) } }, select: { id: true, listingId: true } });
    const listingOfBooking = new Map(bookingList.map((b) => [b.id, b.listingId]));

    const rows = listings.map((l) => {
      const mine = bookings.filter((b) => b.listingId === l.id);
      const count = (st) => mine.filter((b) => b.status === st).reduce((n, b) => n + b._count._all, 0);
      const earned = payments.filter((p) => listingOfBooking.get(p.bookingId) === l.id).reduce((n, p) => n + Number(p._sum.netAmount || 0), 0);
      return {
        id: l.id, title: l.title, type: l.type, status: l.status,
        views: l.viewCount, rating: Number(l.averageRating || 0), reviews: l.ratingCount,
        pending: count("pending"), confirmed: count("confirmed") + count("completed"), cancelled: count("cancelled"),
        earned: Math.round(earned * 100) / 100,
      };
    });
    res.json({
      totals: {
        listings: rows.length,
        views: rows.reduce((n, r) => n + r.views, 0),
        bookings: rows.reduce((n, r) => n + r.pending + r.confirmed, 0),
        confirmed: rows.reduce((n, r) => n + r.confirmed, 0),
        pendingRequests: rows.reduce((n, r) => n + r.pending, 0),
        pendingViewings: viewings,
        earned: Math.round(rows.reduce((n, r) => n + r.earned, 0) * 100) / 100,
      },
      listings: rows,
    });
  } catch (err) { next(err); }
}

module.exports = { getOwnerStats };
