const express = require("express");
const { uuidParams } = require("../middleware/uuidParams");
const c = require("../controllers/calendar.controller");
const { requireAuth, requireRole, optionalAuth } = require("../middleware/auth");
const validate = require("../middleware/validate");
const { createBlockSchema } = require("../validators/calendar.validators");
const { listingWriteLimiter } = require("../middleware/rateLimit");

const router = express.Router({ mergeParams: true });
uuidParams(router);

const OWNERS = ["landlord", "agent", "hotel_manager", "institution", "real_estate", "tourism_operator", "admin"];

router.get("/availability", optionalAuth, c.getAvailability);
router.get("/calendar.ics", c.icsFeed);
router.get("/blocks", requireAuth, requireRole(...OWNERS), c.listBlocks);
router.post("/blocks", requireAuth, requireRole(...OWNERS), listingWriteLimiter, validate(createBlockSchema), c.createBlock);
router.delete("/blocks/:blockId", requireAuth, requireRole(...OWNERS), c.deleteBlock);
router.post("/calendar-token", requireAuth, requireRole(...OWNERS), listingWriteLimiter, c.rotateCalendarToken);

module.exports = router;
