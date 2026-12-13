const express = require("express");
const { getMyPayoutSettings, updateMyPayoutSettings } = require("../controllers/payout.controller");
const { requireAuth, requireReauth } = require("../middleware/auth");
const { passwordLimiter } = require("../middleware/rateLimit");
const validate = require("../middleware/validate");
const { payoutSettingsSchema } = require("../validators/payout.validators");

const router = express.Router();

router.get("/me", requireAuth, getMyPayoutSettings);
// Changing where money is paid out needs the password again.
router.patch("/me", passwordLimiter, requireAuth, requireReauth, validate(payoutSettingsSchema), updateMyPayoutSettings);

module.exports = router;
