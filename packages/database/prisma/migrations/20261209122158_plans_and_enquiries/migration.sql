-- Software plans, subscriptions, upgrade requests and staff-screened enquiries (PRD 14, 15, 19.6).
-- Plans never affect search ordering or verification labels (CLAUDE.md rule 4).

-- CreateEnum
CREATE TYPE "SubscriptionStatus" AS ENUM ('PENDING', 'ACTIVE', 'PAST_DUE', 'SUSPENDED', 'CANCELLED', 'EXPIRED', 'REFUNDED');

-- CreateEnum
CREATE TYPE "SubscriptionSource" AS ENUM ('MANUAL', 'PAYMENT');

-- CreateEnum
CREATE TYPE "EnquiryStatus" AS ENUM ('PENDING_REVIEW', 'DELIVERED', 'DECLINED');

-- CreateTable
CREATE TABLE "plans" (
    "id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "features" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "plans_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "subscriptions" (
    "id" UUID NOT NULL,
    "plan_id" UUID NOT NULL,
    "professional_id" UUID,
    "institution_id" UUID,
    "status" "SubscriptionStatus" NOT NULL DEFAULT 'PENDING',
    "source" "SubscriptionSource" NOT NULL DEFAULT 'MANUAL',
    "starts_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ends_at" TIMESTAMPTZ(6),
    "activated_by_id" UUID,
    "notes" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "subscriptions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "upgrade_requests" (
    "id" UUID NOT NULL,
    "plan_id" UUID NOT NULL,
    "professional_id" UUID,
    "institution_id" UUID,
    "requested_by_id" UUID NOT NULL,
    "contact_phone" TEXT,
    "message" TEXT,
    "status" "ReviewStatus" NOT NULL DEFAULT 'PENDING',
    "reviewed_by_id" UUID,
    "reviewed_at" TIMESTAMPTZ(6),
    "decision_note" TEXT,
    "subscription_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "upgrade_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "enquiries" (
    "id" UUID NOT NULL,
    "professional_id" UUID,
    "institution_id" UUID,
    "sender_name" TEXT NOT NULL,
    "sender_email" TEXT NOT NULL,
    "sender_phone" TEXT,
    "message" TEXT NOT NULL,
    "status" "EnquiryStatus" NOT NULL DEFAULT 'PENDING_REVIEW',
    "reviewed_by_id" UUID,
    "reviewed_at" TIMESTAMPTZ(6),
    "decline_reason" TEXT,
    "consent_at" TIMESTAMPTZ(6) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "enquiries_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "plans_code_key" ON "plans"("code");

-- CreateIndex
CREATE INDEX "subscriptions_professional_id_idx" ON "subscriptions"("professional_id");

-- CreateIndex
CREATE INDEX "subscriptions_institution_id_idx" ON "subscriptions"("institution_id");

-- CreateIndex
CREATE INDEX "subscriptions_status_idx" ON "subscriptions"("status");

-- CreateIndex
CREATE UNIQUE INDEX "upgrade_requests_subscription_id_key" ON "upgrade_requests"("subscription_id");

-- CreateIndex
CREATE INDEX "upgrade_requests_status_idx" ON "upgrade_requests"("status");

-- CreateIndex
CREATE INDEX "enquiries_status_idx" ON "enquiries"("status");

-- CreateIndex
CREATE INDEX "enquiries_professional_id_status_idx" ON "enquiries"("professional_id", "status");

-- CreateIndex
CREATE INDEX "enquiries_institution_id_status_idx" ON "enquiries"("institution_id", "status");

-- AddForeignKey
ALTER TABLE "subscriptions" ADD CONSTRAINT "subscriptions_plan_id_fkey" FOREIGN KEY ("plan_id") REFERENCES "plans"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "subscriptions" ADD CONSTRAINT "subscriptions_professional_id_fkey" FOREIGN KEY ("professional_id") REFERENCES "professionals"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "subscriptions" ADD CONSTRAINT "subscriptions_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "subscriptions" ADD CONSTRAINT "subscriptions_activated_by_id_fkey" FOREIGN KEY ("activated_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "upgrade_requests" ADD CONSTRAINT "upgrade_requests_plan_id_fkey" FOREIGN KEY ("plan_id") REFERENCES "plans"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "upgrade_requests" ADD CONSTRAINT "upgrade_requests_professional_id_fkey" FOREIGN KEY ("professional_id") REFERENCES "professionals"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "upgrade_requests" ADD CONSTRAINT "upgrade_requests_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "upgrade_requests" ADD CONSTRAINT "upgrade_requests_requested_by_id_fkey" FOREIGN KEY ("requested_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "upgrade_requests" ADD CONSTRAINT "upgrade_requests_reviewed_by_id_fkey" FOREIGN KEY ("reviewed_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "upgrade_requests" ADD CONSTRAINT "upgrade_requests_subscription_id_fkey" FOREIGN KEY ("subscription_id") REFERENCES "subscriptions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "enquiries" ADD CONSTRAINT "enquiries_professional_id_fkey" FOREIGN KEY ("professional_id") REFERENCES "professionals"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "enquiries" ADD CONSTRAINT "enquiries_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "enquiries" ADD CONSTRAINT "enquiries_reviewed_by_id_fkey" FOREIGN KEY ("reviewed_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- ── Rules Prisma cannot express ────────────────────────────────────────────────

-- Each subscription, upgrade request and enquiry belongs to exactly one account.
ALTER TABLE "subscriptions" ADD CONSTRAINT "subscriptions_exactly_one_subject_chk"
  CHECK (num_nonnulls("professional_id", "institution_id") = 1);
ALTER TABLE "upgrade_requests" ADD CONSTRAINT "upgrade_requests_exactly_one_subject_chk"
  CHECK (num_nonnulls("professional_id", "institution_id") = 1);
ALTER TABLE "enquiries" ADD CONSTRAINT "enquiries_exactly_one_subject_chk"
  CHECK (num_nonnulls("professional_id", "institution_id") = 1);

ALTER TABLE "subscriptions" ADD CONSTRAINT "subscriptions_dates_chk"
  CHECK ("ends_at" IS NULL OR "ends_at" > "starts_at");

-- At most one ACTIVE subscription and one PENDING upgrade request per account.
CREATE UNIQUE INDEX "subscriptions_one_active_professional_idx"
  ON "subscriptions" ("professional_id") WHERE "status" = 'ACTIVE' AND "professional_id" IS NOT NULL;
CREATE UNIQUE INDEX "subscriptions_one_active_institution_idx"
  ON "subscriptions" ("institution_id") WHERE "status" = 'ACTIVE' AND "institution_id" IS NOT NULL;
CREATE UNIQUE INDEX "upgrade_requests_one_pending_professional_idx"
  ON "upgrade_requests" ("professional_id") WHERE "status" = 'PENDING' AND "professional_id" IS NOT NULL;
CREATE UNIQUE INDEX "upgrade_requests_one_pending_institution_idx"
  ON "upgrade_requests" ("institution_id") WHERE "status" = 'PENDING' AND "institution_id" IS NOT NULL;

-- Enquiries are short and screened: no attachments, no long clinical histories (CLAUDE.md rule 6).
ALTER TABLE "enquiries" ADD CONSTRAINT "enquiries_message_length_chk"
  CHECK (char_length("message") BETWEEN 10 AND 1000);
ALTER TABLE "enquiries" ADD CONSTRAINT "enquiries_decision_chk"
  CHECK (("status" = 'PENDING_REVIEW') = ("reviewed_at" IS NULL));

-- The Pro plan exists everywhere (reference data, not sample data). No price is stored.
INSERT INTO "plans" ("id", "code", "name", "description", "features", "updated_at")
VALUES (
  gen_random_uuid(), 'PRO', 'DoctorDM Pro',
  'Software tools for professionals and institutions. Does not change search ordering or verification.',
  ARRAY['enquiries', 'priority_support'], now()
) ON CONFLICT ("code") DO NOTHING;
