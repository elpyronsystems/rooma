-- Weekly testimonial pop-up: user snooze timestamp and the testimonials table.
ALTER TABLE "users" ADD COLUMN "testimonial_snoozed_until" TIMESTAMP(3);

CREATE TABLE "testimonials" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "quote" TEXT NOT NULL,
    "rating" INTEGER NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "reviewed_by" TEXT,
    "reviewed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "testimonials_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "testimonials_status_created_at_idx" ON "testimonials"("status", "created_at");
CREATE INDEX "testimonials_user_id_idx" ON "testimonials"("user_id");

ALTER TABLE "testimonials" ADD CONSTRAINT "testimonials_user_id_fkey"
  FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
