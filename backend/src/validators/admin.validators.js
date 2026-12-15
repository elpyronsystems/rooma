const { z } = require("zod");

const adminUpdateUserSchema = z
  .object({
    role: z.enum(["seeker", "landlord", "agent", "hotel_manager", "institution", "real_estate", "tourism_operator", "admin"]).optional(),
    isSuspended: z.boolean().optional(),
    providerApproved: z.boolean().optional(),
  })
  .refine((b) => b.role !== undefined || b.isSuspended !== undefined || b.providerApproved !== undefined, {
    message: "Provide role, isSuspended or providerApproved",
  });

module.exports = { adminUpdateUserSchema };
