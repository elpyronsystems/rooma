const { z } = require("zod");

const adminUpdateUserSchema = z
  .object({
    role: z.enum(["seeker", "landlord", "agent", "hotel_manager", "admin"]).optional(),
    isSuspended: z.boolean().optional(),
  })
  .refine((b) => b.role !== undefined || b.isSuspended !== undefined, { message: "Provide role or isSuspended" });

module.exports = { adminUpdateUserSchema };
