-- Tourism: a new listing type, a new provider role, and the details table.
ALTER TYPE "UserRole" ADD VALUE IF NOT EXISTS 'tourism_operator';
ALTER TYPE "ListingType" ADD VALUE IF NOT EXISTS 'tourism';

CREATE TABLE "tourism_details" (
    "listing_id" TEXT NOT NULL,
    "category" TEXT NOT NULL DEFAULT 'attraction',
    "region" TEXT NOT NULL DEFAULT 'ghana',
    "country" TEXT NOT NULL DEFAULT 'Ghana',
    "city" TEXT,
    "duration_text" TEXT,
    "max_guests" INTEGER,

    CONSTRAINT "tourism_details_pkey" PRIMARY KEY ("listing_id")
);

ALTER TABLE "tourism_details" ADD CONSTRAINT "tourism_details_listing_id_fkey"
    FOREIGN KEY ("listing_id") REFERENCES "listings"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE INDEX "tourism_details_region_category_idx" ON "tourism_details"("region", "category");
