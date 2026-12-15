const { z } = require("zod");

const REPORT_REASONS = ["scam_or_fake", "wrong_info", "not_available", "inappropriate", "other"];

const createReportSchema = z.object({
  reason: z.enum(REPORT_REASONS),
  details: z.string().trim().max(1000).optional(),
});

const reviewReportSchema = z.object({
  status: z.enum(["resolved", "dismissed"]),
  // Take the listing down while it is looked into.
  takeDown: z.boolean().optional(),
});

module.exports = { createReportSchema, reviewReportSchema, REPORT_REASONS };
