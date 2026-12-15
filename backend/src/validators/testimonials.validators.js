const { z } = require("zod");

const createTestimonialSchema = z.object({
  quote: z.string().trim().min(20, "Please write at least a sentence (20 characters).").max(400, "Please keep it under 400 characters."),
  rating: z.number().int().min(1).max(5),
});

const reviewTestimonialSchema = z.object({
  status: z.enum(["approved", "rejected", "pending"]),
});

module.exports = { createTestimonialSchema, reviewTestimonialSchema };
