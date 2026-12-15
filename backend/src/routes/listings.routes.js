const express = require("express");
const { createListing, searchListings, getListing, getMyListings, updateListing } = require("../controllers/listings.controller");
const { requireAuth, requireRole, optionalAuth } = require("../middleware/auth");
const { listingWriteLimiter } = require("../middleware/rateLimit");
const { uuidParams } = require("../middleware/uuidParams");
const validate = require("../middleware/validate");
const { createListingSchema, searchListingsSchema, updateListingSchema } = require("../validators/listings.validators");

const router = express.Router();
uuidParams(router);

// Public, browsing/search does not require login
router.get("/", optionalAuth, validate(searchListingsSchema, "query"), searchListings);

// Must come before "/:id", otherwise Express would treat "mine" as an id.
router.get(
  "/mine",
  requireAuth,
  requireRole("landlord", "agent", "hotel_manager", "institution", "real_estate", "tourism_operator", "admin"),
  getMyListings
);

router.get("/:id", optionalAuth, getListing);

// Protected, only providers can create listings
router.post(
  "/",
  listingWriteLimiter,
  requireAuth,
  requireRole("landlord", "agent", "hotel_manager", "institution", "real_estate", "tourism_operator", "admin"),
  validate(createListingSchema),
  createListing
);

router.patch(
  "/:id",
  listingWriteLimiter,
  requireAuth,
  requireRole("landlord", "agent", "hotel_manager", "institution", "real_estate", "tourism_operator", "admin"),
  validate(updateListingSchema),
  updateListing
);

module.exports = router;
