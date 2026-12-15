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

const createAdminInviteSchema = z.object({
  fullName: z.string().trim().min(2, "Enter their full name").max(100),
  email: z.string().trim().toLowerCase().email("Enter a valid email address").max(254),
  currentPassword: z.string().min(1).max(128).optional(),
});

module.exports = { adminUpdateUserSchema, createAdminInviteSchema };
