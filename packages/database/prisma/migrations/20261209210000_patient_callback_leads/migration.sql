-- Patient callback leads ("Book / Get callback") with SMS-verified phone numbers.
-- CreateEnum
CREATE TYPE "LeadStatus" AS ENUM ('NEW', 'SPAM');

-- CreateTable
CREATE TABLE "leads" (
    "id" UUID NOT NULL,
    "professional_id" UUID,
    "institution_id" UUID,
    "patient_name" TEXT NOT NULL,
    "patient_phone" TEXT NOT NULL,
    "need" TEXT,
    "status" "LeadStatus" NOT NULL DEFAULT 'NEW',
    "phone_verified_at" TIMESTAMPTZ(6) NOT NULL,
    "consent_at" TIMESTAMPTZ(6) NOT NULL,
    "marked_by_id" UUID,
    "marked_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "leads_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "phone_otps" (
    "id" UUID NOT NULL,
    "phone" TEXT NOT NULL,
    "code_hash" TEXT NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "expires_at" TIMESTAMPTZ(6) NOT NULL,
    "consumed_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "phone_otps_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "leads_professional_id_status_idx" ON "leads"("professional_id", "status");

-- CreateIndex
CREATE INDEX "leads_institution_id_status_idx" ON "leads"("institution_id", "status");

-- CreateIndex
CREATE INDEX "leads_created_at_idx" ON "leads"("created_at");

-- CreateIndex
CREATE INDEX "phone_otps_phone_created_at_idx" ON "phone_otps"("phone", "created_at");

-- AddForeignKey
ALTER TABLE "leads" ADD CONSTRAINT "leads_professional_id_fkey" FOREIGN KEY ("professional_id") REFERENCES "professionals"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "leads" ADD CONSTRAINT "leads_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "leads" ADD CONSTRAINT "leads_marked_by_id_fkey" FOREIGN KEY ("marked_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- Each lead belongs to exactly one listing.
ALTER TABLE "leads" ADD CONSTRAINT "leads_exactly_one_subject_chk"
  CHECK (num_nonnulls("professional_id", "institution_id") = 1);
-- Short by design: no clinical histories (CLAUDE.md rule 6).
ALTER TABLE "leads" ADD CONSTRAINT "leads_need_length_chk"
  CHECK ("need" IS NULL OR char_length("need") <= 300);
ALTER TABLE "leads" ADD CONSTRAINT "leads_name_length_chk"
  CHECK (char_length("patient_name") BETWEEN 2 AND 120);
ALTER TABLE "leads" ADD CONSTRAINT "leads_phone_e164_chk"
  CHECK ("patient_phone" ~ '^\+91[6-9][0-9]{9}$');
