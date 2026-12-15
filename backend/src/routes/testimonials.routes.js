const express = require("express");
const { uuidParams } = require("../middleware/uuidParams");
const { listPublic, promptStatus, snooze, createTestimonial } = require("../controllers/testimonials.controller");
const { requireAuth } = require("../middleware/auth");
const { testimonialLimiter } = require("../middleware/rateLimit");
const validate = require("../middleware/validate");
const { createTestimonialSchema } = require("../validators/testimonials.validators");

const router = express.Router();
uuidParams(router);

router.get("/", listPublic);
router.get("/prompt", requireAuth, promptStatus);
router.post("/snooze", requireAuth, testimonialLimiter, snooze);
router.post("/", requireAuth, testimonialLimiter, validate(createTestimonialSchema), createTestimonial);

module.exports = router;
