const express = require("express");
const { z } = require("zod");
const { clientErrorLimiter } = require("../middleware/rateLimit");
const { requireCsrfHeader } = require("../middleware/auth");
const validate = require("../middleware/validate");
const { report } = require("../controllers/clientErrors.controller");

const router = express.Router();
const schema = z.object({ message: z.string().max(1000), stack: z.string().max(5000).optional(), page: z.string().max(500).optional() });
router.post("/", clientErrorLimiter, requireCsrfHeader, validate(schema), report);
module.exports = router;
