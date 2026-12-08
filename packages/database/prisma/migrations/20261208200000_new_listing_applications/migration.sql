-- Doctors who are not yet listed can apply for a new listing (Practo-style self sign-up).
-- The claim creates a HIDDEN professional record that is published only on staff approval.
ALTER TABLE "claims" ADD COLUMN "creates_listing" BOOLEAN NOT NULL DEFAULT false;

-- A new-listing application always targets a professional.
ALTER TABLE "claims" ADD CONSTRAINT "claims_creates_listing_professional_chk"
  CHECK (NOT "creates_listing" OR ("type" = 'PROFESSIONAL' AND "professional_id" IS NOT NULL));

-- Provenance for records created from a professional's own application (PRD: clear sources).
INSERT INTO "data_sources" ("id", "code", "name", "kind", "licence_notes")
VALUES (gen_random_uuid(), 'OWNER_SUBMISSION', 'Submitted by the professional', 'OWNER_SUBMISSION',
        'Details supplied by the professional in a new-listing application and checked by DoctorDM staff before publication.')
ON CONFLICT ("code") DO NOTHING;
