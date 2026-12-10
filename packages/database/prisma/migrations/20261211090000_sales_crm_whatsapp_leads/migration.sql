-- WhatsApp leads with patient contacts, first-party traffic counts, and the sales CRM
-- (prospects, activity log, city territories, email sequences). docs/database-schema.md.

-- CreateEnum
CREATE TYPE "LeadSource" AS ENUM ('CALLBACK', 'WHATSAPP');

-- CreateEnum
CREATE TYPE "SalesStage" AS ENUM ('NEW', 'CONTACTED', 'INTERESTED', 'CONVERTED', 'LOST', 'DO_NOT_CONTACT');

-- CreateEnum
CREATE TYPE "SalesActivityType" AS ENUM ('CALL', 'WHATSAPP', 'EMAIL', 'NOTE', 'MEETING', 'STAGE_CHANGE', 'ASSIGNED', 'FOLLOW_UP', 'SYSTEM');

-- CreateEnum
CREATE TYPE "CallOutcome" AS ENUM ('CONNECTED', 'NO_ANSWER', 'BUSY', 'SWITCHED_OFF', 'WRONG_NUMBER', 'CALL_BACK_LATER', 'INTERESTED', 'NOT_INTERESTED');

-- CreateEnum
CREATE TYPE "SequenceStatus" AS ENUM ('ACTIVE', 'DONE', 'STOPPED');

-- AlterTable
ALTER TABLE "leads" ADD COLUMN     "contact_id" UUID,
ADD COLUMN     "page_path" TEXT,
ADD COLUMN     "ref_code" TEXT,
ADD COLUMN     "source" "LeadSource" NOT NULL DEFAULT 'CALLBACK';

-- CreateTable
CREATE TABLE "patient_contacts" (
    "id" UUID NOT NULL,
    "phone" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT,
    "first_source" "LeadSource" NOT NULL,
    "lead_count" INTEGER NOT NULL DEFAULT 0,
    "last_lead_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "patient_contacts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "site_traffic_daily" (
    "day" DATE NOT NULL,
    "page_type" TEXT NOT NULL,
    "views" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "site_traffic_daily_pkey" PRIMARY KEY ("day","page_type")
);

-- CreateTable
CREATE TABLE "listing_stats_daily" (
    "day" DATE NOT NULL,
    "subject_kind" TEXT NOT NULL,
    "subject_id" UUID NOT NULL,
    "views" INTEGER NOT NULL DEFAULT 0,
    "whatsapp_opens" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "listing_stats_daily_pkey" PRIMARY KEY ("day","subject_id")
);

-- CreateTable
CREATE TABLE "sales_prospects" (
    "id" UUID NOT NULL,
    "institution_id" UUID,
    "professional_id" UUID,
    "city_id" UUID,
    "stage" "SalesStage" NOT NULL DEFAULT 'NEW',
    "owner_id" UUID,
    "next_follow_up_at" TIMESTAMPTZ(6),
    "last_contacted_at" TIMESTAMPTZ(6),
    "last_outcome" "CallOutcome",
    "contact_attempts" INTEGER NOT NULL DEFAULT 0,
    "converted_at" TIMESTAMPTZ(6),
    "conversion_type" TEXT,
    "score" INTEGER NOT NULL DEFAULT 0,
    "score_reasons" JSONB,
    "scored_at" TIMESTAMPTZ(6),
    "email_opt_out_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "sales_prospects_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sales_activities" (
    "id" UUID NOT NULL,
    "prospect_id" UUID NOT NULL,
    "user_id" UUID,
    "type" "SalesActivityType" NOT NULL,
    "outcome" "CallOutcome",
    "note" TEXT,
    "meta" JSONB,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "sales_activities_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sales_territories" (
    "user_id" UUID NOT NULL,
    "city_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "sales_territories_pkey" PRIMARY KEY ("user_id","city_id")
);

-- CreateTable
CREATE TABLE "sales_sequence_enrollments" (
    "id" UUID NOT NULL,
    "prospect_id" UUID NOT NULL,
    "sequence" TEXT NOT NULL,
    "step" INTEGER NOT NULL DEFAULT 0,
    "status" "SequenceStatus" NOT NULL DEFAULT 'ACTIVE',
    "to_email" TEXT NOT NULL,
    "next_run_at" TIMESTAMPTZ(6) NOT NULL,
    "last_sent_at" TIMESTAMPTZ(6),
    "stop_reason" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "sales_sequence_enrollments_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "patient_contacts_phone_key" ON "patient_contacts"("phone");

-- CreateIndex
CREATE INDEX "listing_stats_daily_subject_id_day_idx" ON "listing_stats_daily"("subject_id", "day");

-- CreateIndex
CREATE UNIQUE INDEX "sales_prospects_institution_id_key" ON "sales_prospects"("institution_id");

-- CreateIndex
CREATE UNIQUE INDEX "sales_prospects_professional_id_key" ON "sales_prospects"("professional_id");

-- CreateIndex
CREATE INDEX "sales_prospects_city_id_stage_score_idx" ON "sales_prospects"("city_id", "stage", "score");

-- CreateIndex
CREATE INDEX "sales_prospects_owner_id_next_follow_up_at_idx" ON "sales_prospects"("owner_id", "next_follow_up_at");

-- CreateIndex
CREATE INDEX "sales_prospects_stage_score_idx" ON "sales_prospects"("stage", "score");

-- CreateIndex
CREATE INDEX "sales_activities_prospect_id_created_at_idx" ON "sales_activities"("prospect_id", "created_at");

-- CreateIndex
CREATE INDEX "sales_activities_user_id_created_at_idx" ON "sales_activities"("user_id", "created_at");

-- CreateIndex
CREATE INDEX "sales_activities_type_created_at_idx" ON "sales_activities"("type", "created_at");

-- CreateIndex
CREATE INDEX "sales_territories_city_id_idx" ON "sales_territories"("city_id");

-- CreateIndex
CREATE INDEX "sales_sequence_enrollments_status_next_run_at_idx" ON "sales_sequence_enrollments"("status", "next_run_at");

-- CreateIndex
CREATE UNIQUE INDEX "sales_sequence_enrollments_prospect_id_sequence_key" ON "sales_sequence_enrollments"("prospect_id", "sequence");

-- CreateIndex
CREATE UNIQUE INDEX "leads_ref_code_key" ON "leads"("ref_code");

-- CreateIndex
CREATE INDEX "leads_contact_id_idx" ON "leads"("contact_id");

-- CreateIndex
CREATE INDEX "leads_source_created_at_idx" ON "leads"("source", "created_at");

-- AddForeignKey
ALTER TABLE "leads" ADD CONSTRAINT "leads_contact_id_fkey" FOREIGN KEY ("contact_id") REFERENCES "patient_contacts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sales_prospects" ADD CONSTRAINT "sales_prospects_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sales_prospects" ADD CONSTRAINT "sales_prospects_professional_id_fkey" FOREIGN KEY ("professional_id") REFERENCES "professionals"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sales_prospects" ADD CONSTRAINT "sales_prospects_city_id_fkey" FOREIGN KEY ("city_id") REFERENCES "cities"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sales_prospects" ADD CONSTRAINT "sales_prospects_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sales_activities" ADD CONSTRAINT "sales_activities_prospect_id_fkey" FOREIGN KEY ("prospect_id") REFERENCES "sales_prospects"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sales_activities" ADD CONSTRAINT "sales_activities_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sales_territories" ADD CONSTRAINT "sales_territories_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sales_territories" ADD CONSTRAINT "sales_territories_city_id_fkey" FOREIGN KEY ("city_id") REFERENCES "cities"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sales_sequence_enrollments" ADD CONSTRAINT "sales_sequence_enrollments_prospect_id_fkey" FOREIGN KEY ("prospect_id") REFERENCES "sales_prospects"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- A lead belongs to at most one listing: a WhatsApp support enquiry from a non-listing page has
-- none. Callback leads still always name a listing.
ALTER TABLE "leads" DROP CONSTRAINT "leads_exactly_one_subject_chk";
ALTER TABLE "leads" ADD CONSTRAINT "leads_at_most_one_subject_chk"
  CHECK (num_nonnulls("professional_id", "institution_id") <= 1);
ALTER TABLE "leads" ADD CONSTRAINT "leads_callback_has_subject_chk"
  CHECK ("source" <> 'CALLBACK' OR num_nonnulls("professional_id", "institution_id") = 1);

ALTER TABLE "patient_contacts" ADD CONSTRAINT "patient_contacts_phone_e164_chk"
  CHECK ("phone" ~ '^\+91[6-9][0-9]{9}$');
ALTER TABLE "patient_contacts" ADD CONSTRAINT "patient_contacts_name_length_chk"
  CHECK (char_length("name") BETWEEN 2 AND 120);

-- A prospect is exactly one listing.
ALTER TABLE "sales_prospects" ADD CONSTRAINT "sales_prospects_exactly_one_subject_chk"
  CHECK (num_nonnulls("professional_id", "institution_id") = 1);
ALTER TABLE "sales_prospects" ADD CONSTRAINT "sales_prospects_score_range_chk"
  CHECK ("score" BETWEEN 0 AND 100);
ALTER TABLE "sales_activities" ADD CONSTRAINT "sales_activities_note_length_chk"
  CHECK ("note" IS NULL OR char_length("note") <= 2000);
ALTER TABLE "listing_stats_daily" ADD CONSTRAINT "listing_stats_daily_kind_chk"
  CHECK ("subject_kind" IN ('institution', 'professional'));

-- Sales permissions and roles. The live database is not re-seeded, so reference rows that new
-- code depends on are added here (idempotent; the seed upserts the same rows).
INSERT INTO "permissions" ("id", "code", "description") VALUES
  (gen_random_uuid(), 'sales.work', 'Work the sales CRM: call prospects, log calls, notes and follow-ups'),
  (gen_random_uuid(), 'sales.manage', 'Manage the sales team, city territories, automations and the sales dashboard')
ON CONFLICT ("code") DO NOTHING;

INSERT INTO "roles" ("id", "code", "name", "is_system", "updated_at") VALUES
  (gen_random_uuid(), 'SALES_EXECUTIVE', 'Sales Executive', true, CURRENT_TIMESTAMP),
  (gen_random_uuid(), 'SALES_MANAGER', 'Sales Manager', true, CURRENT_TIMESTAMP)
ON CONFLICT ("code") DO NOTHING;

INSERT INTO "role_permissions" ("role_id", "permission_id")
SELECT r."id", p."id" FROM "roles" r JOIN "permissions" p ON
  (r."code" = 'SALES_EXECUTIVE' AND p."code" = 'sales.work')
  OR (r."code" = 'SALES_MANAGER' AND p."code" IN ('sales.work', 'sales.manage', 'enquiries.review'))
  OR (r."code" = 'SUPER_ADMINISTRATOR' AND p."code" IN ('sales.work', 'sales.manage'))
ON CONFLICT DO NOTHING;
