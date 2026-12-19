-- Clinics and hospitals that are not listed yet can apply for a new listing, like doctors can.
-- The claim creates a HIDDEN institution that is published only on staff approval.
ALTER TABLE "claims" DROP CONSTRAINT "claims_creates_listing_professional_chk";
ALTER TABLE "claims" ADD CONSTRAINT "claims_creates_listing_subject_chk"
  CHECK (
    NOT "creates_listing"
    OR ("type" = 'PROFESSIONAL' AND "professional_id" IS NOT NULL)
    OR ("type" = 'INSTITUTION' AND "institution_id" IS NOT NULL)
  );

-- Which legal registration the applicant gave (Clinical Establishments Act / state licence, or
-- ABDM HFR ID). The number goes in submitted_registration_number and the issuing authority in
-- submitted_registration_details. The institution identifier is created only on approval.
ALTER TABLE "claims" ADD COLUMN "submitted_identifier_scheme" "InstitutionIdentifierScheme";
ALTER TABLE "claims" ADD CONSTRAINT "claims_identifier_scheme_institution_chk"
  CHECK ("submitted_identifier_scheme" IS NULL OR "type" = 'INSTITUTION');

-- A town typed in by an applicant that was not in the reference list. It stays out of public
-- city lists until a listing there is published, so unreviewed text never reaches public pages.
ALTER TABLE "cities" ADD COLUMN "is_user_submitted" BOOLEAN NOT NULL DEFAULT false;
