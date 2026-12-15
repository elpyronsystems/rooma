const express = require("express");
const { uuidParams } = require("../middleware/uuidParams");
const { requestViewing } = require("../controllers/viewings.controller");
const { startConversation } = require("../controllers/messages.controller");
const { requireAuth, requireRole } = require("../middleware/auth");
const validate = require("../middleware/validate");
const { createViewingSchema, startConversationSchema } = require("../validators/engagement.validators");
const { viewingLimiter, messageLimiter } = require("../middleware/rateLimit");

const router = express.Router({ mergeParams: true });
uuidParams(router);

// Seekers (and admins) ask for viewings and start chats; providers answer.
router.post("/viewings", requireAuth, requireRole("seeker", "admin"), viewingLimiter, validate(createViewingSchema), requestViewing);
router.post("/conversations", requireAuth, requireRole("seeker", "admin"), messageLimiter, validate(startConversationSchema), startConversation);

module.exports = router;
