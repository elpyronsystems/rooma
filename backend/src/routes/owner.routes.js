const express = require("express");
const { getOwnerStats } = require("../controllers/ownerStats.controller");
const { requireAuth, requireRole } = require("../middleware/auth");

const router = express.Router();
router.get("/stats", requireAuth, requireRole("landlord", "agent", "hotel_manager", "institution", "real_estate", "tourism_operator", "admin"), getOwnerStats);
module.exports = router;
