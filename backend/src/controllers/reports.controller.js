const prisma = require("../config/prisma");
const { recordAudit } = require("../utils/audit");
const { publicName } = require("../utils/publicName");

/** POST /api/listings/:listingId/report — a signed-in user flags a listing. */
async function createReport(req, res, next) {
  try {
    const { listingId } = req.params;
    const listing = await prisma.listing.findUnique({ where: { id: listingId }, select: { id: true, ownerId: true, status: true } });
    if (!listing || listing.status !== "active") return res.status(404).json({ error: "Listing not found" });
    if (listing.ownerId === req.user.id) return res.status(403).json({ error: "You can't report your own listing." });

    const { reason, details } = req.body;
    await prisma.listingReport.upsert({
      where: { listingId_reporterId: { listingId, reporterId: req.user.id } },
      update: { reason, details: details || null, status: "open", resolvedAt: null },
      create: { listingId, reporterId: req.user.id, reason, details: details || null },
    });
    res.status(201).json({ message: "Thanks — our team will look into this listing." });
  } catch (err) {
    next(err);
  }
}

/** GET /api/admin/reports — newest first, open ones on top. */
async function adminListReports(req, res, next) {
  try {
    const reports = await prisma.listingReport.findMany({
      orderBy: [{ status: "desc" }, { createdAt: "desc" }],
      take: 200,
      include: {
        listing: { select: { id: true, title: true, status: true, owner: { select: { fullName: true } } } },
        reporter: { select: { fullName: true } },
      },
    });
    res.json(
      reports.map((r) => ({
        id: r.id,
        reason: r.reason,
        details: r.details,
        status: r.status,
        createdAt: r.createdAt,
        reporter: publicName(r.reporter?.fullName),
        listing: r.listing && { id: r.listing.id, title: r.listing.title, status: r.listing.status, owner: r.listing.owner?.fullName },
      }))
    );
  } catch (err) {
    next(err);
  }
}

/** PATCH /api/admin/reports/:id — resolve or dismiss, optionally taking the listing down. */
async function adminReviewReport(req, res, next) {
  try {
    const report = await prisma.listingReport.findUnique({ where: { id: req.params.id } });
    if (!report) return res.status(404).json({ error: "Report not found" });
    const { status, takeDown } = req.body;

    const updated = await prisma.listingReport.update({
      where: { id: report.id },
      data: { status, resolvedAt: new Date() },
    });
    if (takeDown) {
      // "archived" can only be undone by an admin (owners can't reactivate it).
      await prisma.listing.update({ where: { id: report.listingId }, data: { status: "archived" } });
    }
    await recordAudit({
      actorId: req.user.id,
      action: "listing_report_reviewed",
      entityType: "listing_report",
      entityId: report.id,
      metadata: { status, takeDown: Boolean(takeDown), listingId: report.listingId },
    });
    res.json({ id: updated.id, status: updated.status });
  } catch (err) {
    next(err);
  }
}

module.exports = { createReport, adminListReports, adminReviewReport };
