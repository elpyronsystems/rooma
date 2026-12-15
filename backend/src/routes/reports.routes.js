const express = require("express");
const { uuidParams } = require("../middleware/uuidParams");
const { createReport } = require("../controllers/reports.controller");
const { requireAuth } = require("../middleware/auth");
const validate = require("../middleware/validate");
const { reportLimiter } = require("../middleware/rateLimit");
const { createReportSchema } = require("../validators/reports.validators");

const router = express.Router({ mergeParams: true });
uuidParams(router);

router.post("/", requireAuth, reportLimiter, validate(createReportSchema), createReport);

module.exports = router;
