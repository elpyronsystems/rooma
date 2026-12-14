const express = require("express");
const { uuidParams } = require("../middleware/uuidParams");
const { saveListing, unsaveListing, getSavedListings } = require("../controllers/savedListings.controller");
const { requireAuth } = require("../middleware/auth");

const router = express.Router();
uuidParams(router);

router.get("/", requireAuth, getSavedListings);
router.post("/:listingId", requireAuth, saveListing);
router.delete("/:listingId", requireAuth, unsaveListing);

module.exports = router;
