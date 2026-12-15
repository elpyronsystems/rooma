-- Listing: cancellation policy, view counter, iCal feed token
ALTER TABLE "listings" ADD COLUMN "cancellation_policy" TEXT NOT NULL DEFAULT 'moderate';
ALTER TABLE "listings" ADD COLUMN "view_count" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "listings" ADD COLUMN "calendar_token" TEXT;
CREATE UNIQUE INDEX "listings_calendar_token_key" ON "listings"("calendar_token");

-- Booking: cancellation and refund tracking
ALTER TABLE "bookings" ADD COLUMN "cancelled_at" TIMESTAMP(3);
ALTER TABLE "bookings" ADD COLUMN "refund_amount" DECIMAL(12,2);
ALTER TABLE "bookings" ADD COLUMN "refund_status" TEXT;

-- Blocked dates
CREATE TABLE "listing_blocks" (
    "id" TEXT NOT NULL,
    "listing_id" TEXT NOT NULL,
    "start_date" DATE NOT NULL,
    "end_date" DATE NOT NULL,
    "note" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "listing_blocks_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "listing_blocks_listing_id_start_date_idx" ON "listing_blocks"("listing_id", "start_date");
ALTER TABLE "listing_blocks" ADD CONSTRAINT "listing_blocks_listing_id_fkey" FOREIGN KEY ("listing_id") REFERENCES "listings"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Viewing requests
CREATE TABLE "viewing_requests" (
    "id" TEXT NOT NULL,
    "listing_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "preferred_date" TIMESTAMP(3) NOT NULL,
    "note" TEXT,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "viewing_requests_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "viewing_requests_listing_id_status_idx" ON "viewing_requests"("listing_id", "status");
CREATE INDEX "viewing_requests_user_id_idx" ON "viewing_requests"("user_id");
ALTER TABLE "viewing_requests" ADD CONSTRAINT "viewing_requests_listing_id_fkey" FOREIGN KEY ("listing_id") REFERENCES "listings"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "viewing_requests" ADD CONSTRAINT "viewing_requests_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Messaging
CREATE TABLE "conversations" (
    "id" TEXT NOT NULL,
    "listing_id" TEXT NOT NULL,
    "seeker_id" TEXT NOT NULL,
    "owner_id" TEXT NOT NULL,
    "last_message_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "conversations_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "conversations_listing_id_seeker_id_key" ON "conversations"("listing_id", "seeker_id");
CREATE INDEX "conversations_seeker_id_last_message_at_idx" ON "conversations"("seeker_id", "last_message_at");
CREATE INDEX "conversations_owner_id_last_message_at_idx" ON "conversations"("owner_id", "last_message_at");
ALTER TABLE "conversations" ADD CONSTRAINT "conversations_listing_id_fkey" FOREIGN KEY ("listing_id") REFERENCES "listings"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "conversations" ADD CONSTRAINT "conversations_seeker_id_fkey" FOREIGN KEY ("seeker_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "conversations" ADD CONSTRAINT "conversations_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "messages" (
    "id" TEXT NOT NULL,
    "conversation_id" TEXT NOT NULL,
    "sender_id" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "read_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "messages_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "messages_conversation_id_created_at_idx" ON "messages"("conversation_id", "created_at");
ALTER TABLE "messages" ADD CONSTRAINT "messages_conversation_id_fkey" FOREIGN KEY ("conversation_id") REFERENCES "conversations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "messages" ADD CONSTRAINT "messages_sender_id_fkey" FOREIGN KEY ("sender_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
