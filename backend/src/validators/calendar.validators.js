const { z } = require("zod");

const dateOnly = z.string().date("use a date like 2026-12-31");

const createBlockSchema = z.object({
  startDate: dateOnly,
  endDate: dateOnly,
  note: z.string().trim().max(200).optional(),
}).refine((b) => new Date(b.endDate) >= new Date(b.startDate), { message: "endDate must be on or after startDate", path: ["endDate"] })
  .refine((b) => (new Date(b.endDate) - new Date(b.startDate)) / 86400000 <= 366, { message: "A block can be at most one year", path: ["endDate"] });

module.exports = { createBlockSchema };
