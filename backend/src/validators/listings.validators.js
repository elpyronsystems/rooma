const { z } = require("zod");

const TOURISM_CATEGORIES = ["attraction", "tour", "park", "beach", "heritage", "culture", "adventure", "lodge", "food"];
const TOURISM_REGIONS = ["accra", "ghana", "africa", "beyond"];

const createListingSchema = z.object({
  type: z.enum(["hostel", "hotel", "rental", "sale", "tourism"]),
  title: z.string().trim().min(3, "title must be at least 3 characters").max(200),
  description: z.string().max(5000).optional(),
  price: z.number().positive("price must be a positive number").max(1_000_000_000, "price is too large"),
  currency: z.string().length(3).optional(),
  priceNegotiable: z.boolean().optional(),
  cancellationPolicy: z.enum(["flexible", "moderate", "strict"]).optional(),
  studentsOnly: z.boolean().optional(),
  address: z.string().max(300).optional(),
  latitude: z.number().min(-90).max(90).optional(),
  longitude: z.number().min(-180).max(180).optional(),
  hostelDetails: z.object({
    universityId: z.string().uuid().optional(),
    roomType: z.string().max(100).optional(),
    capacity: z.number().int().positive().max(10000).optional(),
    distanceToCampusKm: z.number().nonnegative().max(10000).optional(),
  }).optional(),
  hotelDetails: z.object({
    starRating: z.number().int().min(1).max(5).optional(),
    amenities: z.array(z.string().max(100)).max(50).optional(),
  }).optional(),
  rentalDetails: z.object({
    bedrooms: z.number().int().nonnegative().max(100).optional(),
    bathrooms: z.number().int().nonnegative().max(100).optional(),
    leaseTerm: z.string().max(100).optional(),
    furnished: z.boolean().optional(),
  }).optional(),
  saleDetails: z.object({
    bedrooms: z.number().int().nonnegative().max(100).optional(),
    bathrooms: z.number().int().nonnegative().max(100).optional(),
    landSizeSqm: z.number().positive().max(1e9).optional(),
  }).optional(),
  tourismDetails: z.object({
    category: z.enum(TOURISM_CATEGORIES).optional(),
    region: z.enum(TOURISM_REGIONS).optional(),
    country: z.string().trim().min(2).max(80).optional(),
    city: z.string().trim().max(80).optional(),
    durationText: z.string().trim().max(60).optional(),
    maxGuests: z.number().int().positive().max(10000).optional(),
  }).optional(),
});

// Query params arrive as strings, so this schema coerces them to the
// right type instead of assuming numbers, this fixes a real bug where
// Number("garbage") silently became NaN and broke the Prisma filter.
const searchListingsSchema = z.object({
  type: z.enum(["hostel", "hotel", "rental", "sale", "tourism"]).optional(),
  minPrice: z.coerce.number().nonnegative().optional(),
  maxPrice: z.coerce.number().nonnegative().optional(),
  universityId: z.string().uuid().optional(),
  search: z.string().max(200).optional(),
  // "Near me": both lat and lng are needed together. Results come back
  // nearest first with a distanceKm on each listing.
  lat: z.coerce.number().min(-90).max(90).optional(),
  lng: z.coerce.number().min(-180).max(180).optional(),
  radiusKm: z.coerce.number().positive().max(200).optional(),
  // Filters and sorting
  amenities: z.string().max(500).optional(), // comma separated, hotel amenities
  minRating: z.coerce.number().min(0).max(5).optional(),
  bedrooms: z.coerce.number().int().min(0).max(50).optional(), // at least this many (rentals, sales)
  furnished: z.enum(["true", "false"]).optional(),
  region: z.enum(TOURISM_REGIONS).optional(),
  category: z.enum(TOURISM_CATEGORIES).optional(),
  sort: z.enum(["newest", "price_asc", "price_desc", "rating"]).optional(),
}).refine((q) => (q.lat === undefined) === (q.lng === undefined), {
  message: "lat and lng must be given together",
  path: ["lat"],
});

const updateListingSchema = z.object({
  title: z.string().trim().min(3, "title must be at least 3 characters").max(200).optional(),
  description: z.string().max(5000).optional(),
  price: z.number().positive("price must be a positive number").max(1_000_000_000, "price is too large").optional(),
  currency: z.string().length(3).optional(),
  priceNegotiable: z.boolean().optional(),
  cancellationPolicy: z.enum(["flexible", "moderate", "strict"]).optional(),
  studentsOnly: z.boolean().optional(),
  address: z.string().max(300).optional(),
  latitude: z.number().min(-90).max(90).nullable().optional(),
  longitude: z.number().min(-180).max(180).nullable().optional(),
  status: z.enum(["draft", "pending_review", "active", "inactive", "archived"]).optional(),
  hostelDetails: z.object({
    universityId: z.string().uuid().optional(),
    roomType: z.string().max(100).optional(),
    capacity: z.number().int().positive().max(10000).optional(),
    distanceToCampusKm: z.number().nonnegative().max(10000).optional(),
  }).optional(),
  hotelDetails: z.object({
    starRating: z.number().int().min(1).max(5).optional(),
    amenities: z.array(z.string().max(100)).max(50).optional(),
  }).optional(),
  rentalDetails: z.object({
    bedrooms: z.number().int().nonnegative().max(100).optional(),
    bathrooms: z.number().int().nonnegative().max(100).optional(),
    leaseTerm: z.string().max(100).optional(),
    furnished: z.boolean().optional(),
  }).optional(),
  saleDetails: z.object({
    bedrooms: z.number().int().nonnegative().max(100).optional(),
    bathrooms: z.number().int().nonnegative().max(100).optional(),
    landSizeSqm: z.number().positive().max(1e9).optional(),
  }).optional(),
  tourismDetails: z.object({
    category: z.enum(TOURISM_CATEGORIES).optional(),
    region: z.enum(TOURISM_REGIONS).optional(),
    country: z.string().trim().min(2).max(80).optional(),
    city: z.string().trim().max(80).optional(),
    durationText: z.string().trim().max(60).optional(),
    maxGuests: z.number().int().positive().max(10000).optional(),
  }).optional(),
});

module.exports = { TOURISM_CATEGORIES, TOURISM_REGIONS, createListingSchema, searchListingsSchema, updateListingSchema };
