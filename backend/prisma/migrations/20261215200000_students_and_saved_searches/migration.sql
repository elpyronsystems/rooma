-- Student verification (school email) and student-only hostels
ALTER TABLE "users" ADD COLUMN "student_verified_at" TIMESTAMP(3);
ALTER TABLE "users" ADD COLUMN "school_email" TEXT;
ALTER TABLE "listings" ADD COLUMN "students_only" BOOLEAN NOT NULL DEFAULT false;

CREATE TABLE "student_verifications" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "school_email" TEXT NOT NULL,
    "code_hash" TEXT NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "verified_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "student_verifications_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "student_verifications_user_id_created_at_idx" ON "student_verifications"("user_id", "created_at");
ALTER TABLE "student_verifications" ADD CONSTRAINT "student_verifications_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Saved searches with optional email alerts
CREATE TABLE "saved_searches" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "filters" JSONB NOT NULL,
    "alerts_on" BOOLEAN NOT NULL DEFAULT true,
    "last_alert_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "saved_searches_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "saved_searches_user_id_idx" ON "saved_searches"("user_id");
CREATE INDEX "saved_searches_alerts_on_idx" ON "saved_searches"("alerts_on");
ALTER TABLE "saved_searches" ADD CONSTRAINT "saved_searches_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
