const express = require("express");
const { z } = require("zod");
const { requireAuth } = require("../middleware/auth");
const { studentVerifyLimiter } = require("../middleware/rateLimit");
const validate = require("../middleware/validate");
const { status, start, confirm } = require("../controllers/students.controller");

const router = express.Router();
const startSchema = z.object({ schoolEmail: z.string().trim().email().max(200) });
const confirmSchema = z.object({ code: z.string().trim().min(4).max(16) });

router.get("/status", requireAuth, status);
router.post("/verify/start", studentVerifyLimiter, requireAuth, validate(startSchema), start);
router.post("/verify/confirm", studentVerifyLimiter, requireAuth, validate(confirmSchema), confirm);

module.exports = router;
