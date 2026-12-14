-- Email verification and provider approval.
ALTER TABLE "users" ADD COLUMN "email_verified_at" TIMESTAMP(3);
ALTER TABLE "users" ADD COLUMN "provider_approved_at" TIMESTAMP(3);

-- Everyone who is already a provider (or admin) keeps working: they are
-- treated as approved. Only providers who sign up from now on need review.
UPDATE "users" SET "provider_approved_at" = NOW()
WHERE "role" IN ('landlord', 'agent', 'hotel_manager', 'admin');

-- Codes that were stored in plain text can no longer be checked (codes are
-- now stored hashed), so any still-unused ones are closed. Those people
-- simply ask for a new code.
UPDATE "sms_verifications" SET "expires_at" = NOW() WHERE "verified_at" IS NULL;
