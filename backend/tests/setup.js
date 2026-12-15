// Mocks the Prisma client for all tests. These unit tests check request
// handling and security rules without a real database.
process.env.JWT_SECRET = process.env.JWT_SECRET || "test-secret-that-is-definitely-longer-than-32-chars";
process.env.PWNED_PASSWORD_CHECK = "off";

jest.mock("../src/config/prisma", () => ({
  user: { findUnique: jest.fn(), findFirst: jest.fn(), findMany: jest.fn(), create: jest.fn(), update: jest.fn() },
  listing: { findUnique: jest.fn(), findMany: jest.fn().mockResolvedValue([]), create: jest.fn(), update: jest.fn(), updateMany: jest.fn().mockResolvedValue({ count: 0 }) },
  webauthnCredential: { count: jest.fn().mockResolvedValue(0), findMany: jest.fn().mockResolvedValue([]), findFirst: jest.fn(), findUnique: jest.fn(), create: jest.fn(), update: jest.fn(), deleteMany: jest.fn() },
  roomType: { findUnique: jest.fn() },
  booking: {
    groupBy: jest.fn(), findFirst: jest.fn(), create: jest.fn(), findUnique: jest.fn(), findMany: jest.fn(), update: jest.fn(),
    count: jest.fn().mockResolvedValue(0), updateMany: jest.fn().mockResolvedValue({ count: 1 }),
  },
  payment: {
    groupBy: jest.fn(), create: jest.fn(), findUnique: jest.fn(), findFirst: jest.fn().mockResolvedValue(null), update: jest.fn(),
    updateMany: jest.fn().mockResolvedValue({ count: 1 }),
  },
  listingMedia: { count: jest.fn().mockResolvedValue(0), create: jest.fn(), findUnique: jest.fn(), findMany: jest.fn() },
  listingDocument: { count: jest.fn().mockResolvedValue(0), create: jest.fn(), findUnique: jest.fn(), findMany: jest.fn() },
  smsVerification: { findFirst: jest.fn(), findMany: jest.fn().mockResolvedValue([]), create: jest.fn(), update: jest.fn(), updateMany: jest.fn().mockResolvedValue({ count: 0 }) },
  session: {
    create: jest.fn(),
    findUnique: jest.fn(),
    findFirst: jest.fn(),
    findMany: jest.fn(),
    update: jest.fn().mockResolvedValue({}),
    updateMany: jest.fn().mockResolvedValue({ count: 1 }),
  },
  passwordResetToken: {
    create: jest.fn(),
    findUnique: jest.fn(),
    updateMany: jest.fn().mockResolvedValue({ count: 0 }),
  },
  auditLog: { create: jest.fn().mockResolvedValue({}) },
  listingReport: { upsert: jest.fn(), findMany: jest.fn().mockResolvedValue([]), findUnique: jest.fn(), update: jest.fn() },
  listingBlock: { findMany: jest.fn().mockResolvedValue([]), count: jest.fn().mockResolvedValue(0), create: jest.fn(), deleteMany: jest.fn() },
  viewingRequest: { count: jest.fn().mockResolvedValue(0), create: jest.fn(), findMany: jest.fn().mockResolvedValue([]), findUnique: jest.fn(), updateMany: jest.fn() },
  conversation: { findUnique: jest.fn(), findMany: jest.fn().mockResolvedValue([]), upsert: jest.fn(), update: jest.fn() },
  message: { create: jest.fn(), findMany: jest.fn().mockResolvedValue([]), updateMany: jest.fn() },
  studentVerification: { findFirst: jest.fn(), create: jest.fn(), update: jest.fn(), updateMany: jest.fn().mockResolvedValue({ count: 1 }) },
  savedSearch: { findMany: jest.fn().mockResolvedValue([]), count: jest.fn().mockResolvedValue(0), create: jest.fn(), update: jest.fn(), updateMany: jest.fn(), deleteMany: jest.fn() },
  rating: { upsert: jest.fn(), aggregate: jest.fn(), findMany: jest.fn() },
  testimonial: { create: jest.fn(), findMany: jest.fn().mockResolvedValue([]), findUnique: jest.fn(), update: jest.fn() },
  savedListing: { upsert: jest.fn(), findUnique: jest.fn(), delete: jest.fn(), findMany: jest.fn() },
  $transaction: jest.fn(),
}));
