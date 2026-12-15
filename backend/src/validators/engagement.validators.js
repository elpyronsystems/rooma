const { z } = require("zod");

const createViewingSchema = z.object({
  preferredDate: z.string().datetime({ offset: true }).or(z.string().date()),
  note: z.string().trim().max(500).optional(),
}).refine((v) => new Date(v.preferredDate).getTime() > Date.now() - 86400000, { message: "Pick a date from today onwards", path: ["preferredDate"] });

const reviewViewingSchema = z.object({ status: z.enum(["confirmed", "declined"]) });

const startConversationSchema = z.object({ body: z.string().trim().min(1, "Write a message").max(1000) });
const sendMessageSchema = z.object({ body: z.string().trim().min(1, "Write a message").max(1000) });

module.exports = { createViewingSchema, reviewViewingSchema, startConversationSchema, sendMessageSchema };
