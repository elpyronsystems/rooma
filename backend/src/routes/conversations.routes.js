const express = require("express");
const { uuidParams } = require("../middleware/uuidParams");
const c = require("../controllers/messages.controller");
const { requireAuth } = require("../middleware/auth");
const validate = require("../middleware/validate");
const { sendMessageSchema } = require("../validators/engagement.validators");
const { messageLimiter } = require("../middleware/rateLimit");

const router = express.Router();
uuidParams(router);

router.get("/", requireAuth, c.listConversations);
router.get("/:conversationId/messages", requireAuth, c.getMessages);
router.post("/:conversationId/messages", requireAuth, messageLimiter, validate(sendMessageSchema), c.sendMessage);

module.exports = router;
