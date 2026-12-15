const express = require("express");
const { z } = require("zod");
const { requireAuth } = require("../middleware/auth");
const { savedSearchLimiter } = require("../middleware/rateLimit");
const { uuidParams } = require("../middleware/uuidParams");
const validate = require("../middleware/validate");
const { list, create, update, remove } = require("../controllers/savedSearches.controller");

const router = express.Router();
uuidParams(router);

// Only these fields are kept, so nothing odd is ever stored.
const filtersSchema = z.object({
  type: z.enum(["hostel", "hotel", "rental", "sale"]).optional(),
  minPrice: z.number().nonnegative().optional(),
  maxPrice: z.number().nonnegative().optional(),
  universityId: z.string().uuid().optional(),
  search: z.string().max(200).optional(),
  amenities: z.string().max(500).optional(),
  bedrooms: z.number().int().min(0).max(50).optional(),
  furnished: z.enum(["true", "false"]).optional(),
  lat: z.number().min(-90).max(90).optional(),
  lng: z.number().min(-180).max(180).optional(),
  radiusKm: z.number().positive().max(200).optional(),
}).strict();
const createSchema = z.object({ name: z.string().trim().min(1).max(80), filters: filtersSchema, alertsOn: z.boolean().optional() });
const updateSchema = z.object({ alertsOn: z.boolean() });

router.use(requireAuth);
router.get("/", list);
router.post("/", savedSearchLimiter, validate(createSchema), create);
router.patch("/:id", savedSearchLimiter, validate(updateSchema), update);
router.delete("/:id", savedSearchLimiter, remove);

module.exports = router;
