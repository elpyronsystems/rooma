const express = require("express");
const { uuidParams } = require("../middleware/uuidParams");
const {
  getUsers,
  updateUser,
  deleteUser,
  getAdminListings,
  getSupportMessages,
  updateSupportMessage,
  getDocuments,
  updateDocument,
  getAnalytics,
} = require("../controllers/admin.controller");
const { adminList: adminListTestimonials, adminReview: adminReviewTestimonial } = require("../controllers/testimonials.controller");
const { reviewTestimonialSchema } = require("../validators/testimonials.validators");
const { markRefundProcessed } = require("../controllers/bookings.controller");
const { adminListReports, adminReviewReport } = require("../controllers/reports.controller");
const { reviewReportSchema } = require("../validators/reports.validators");
const { getPlatformPayoutSettings, updatePlatformPayoutSettings } = require("../controllers/payout.controller");
const { requireAuth, requireRole, requireReauth } = require("../middleware/auth");
const { passwordLimiter } = require("../middleware/rateLimit");
const validate = require("../middleware/validate");
const { payoutSettingsSchema } = require("../validators/payout.validators");
const { adminUpdateUserSchema, createAdminInviteSchema } = require("../validators/admin.validators");
const invites = require("../controllers/adminInvites.controller");

const router = express.Router();
uuidParams(router);

// Every route here is admin-only.
router.use(requireAuth, requireRole("admin"));

router.get("/users", getUsers);
router.patch("/users/:id", validate(adminUpdateUserSchema), updateUser);
router.delete("/users/:id", deleteUser);

router.post("/invites", passwordLimiter, requireReauth, validate(createAdminInviteSchema), invites.createInvite);
router.get("/invites", invites.listInvites);
router.delete("/invites/:id", invites.revokeInvite);

router.get("/listings", getAdminListings);

router.get("/support-messages", getSupportMessages);
router.patch("/support-messages/:id", updateSupportMessage);

router.get("/documents", getDocuments);
router.patch("/documents/:id", updateDocument);

router.get("/analytics", getAnalytics);

router.get("/testimonials", adminListTestimonials);
router.patch("/testimonials/:id", validate(reviewTestimonialSchema), adminReviewTestimonial);

router.get("/refunds", async (req, res, next) => {
  try {
    const prisma = require("../config/prisma");
    const rows = await prisma.booking.findMany({
      where: { refundStatus: { in: ["pending", "processed"] } }, orderBy: { cancelledAt: "desc" }, take: 200,
      select: { id: true, refundAmount: true, refundStatus: true, currency: true, cancelledAt: true, listing: { select: { title: true } }, user: { select: { fullName: true, phoneNumber: true } } },
    });
    res.json(rows);
  } catch (err) { next(err); }
});
router.patch("/bookings/:id/refund", markRefundProcessed);

router.get("/reports", adminListReports);
router.patch("/reports/:id", validate(reviewReportSchema), adminReviewReport);

router.get("/payout-settings", getPlatformPayoutSettings);
router.patch("/payout-settings", passwordLimiter, requireReauth, validate(payoutSettingsSchema), updatePlatformPayoutSettings);

module.exports = router;
