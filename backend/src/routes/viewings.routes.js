const express = require("express");
const { uuidParams } = require("../middleware/uuidParams");
const c = require("../controllers/viewings.controller");
const { requireAuth, requireRole } = require("../middleware/auth");
const validate = require("../middleware/validate");
const { reviewViewingSchema } = require("../validators/engagement.validators");

const router = express.Router();
uuidParams(router);

const OWNERS = ["landlord", "agent", "hotel_manager", "institution", "real_estate", "tourism_operator", "admin"];
router.get("/mine", requireAuth, c.myViewings);
router.get("/owner", requireAuth, requireRole(...OWNERS), c.ownerViewings);
router.patch("/:id", requireAuth, requireRole(...OWNERS), validate(reviewViewingSchema), c.reviewViewing);

module.exports = router;
