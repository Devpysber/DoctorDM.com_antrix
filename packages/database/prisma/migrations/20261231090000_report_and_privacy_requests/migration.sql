-- Public "Report or request" form: rights requests, listing corrections/removals, complaints.
ALTER TYPE "PrivacyRequestType" ADD VALUE 'LISTING_CORRECTION';
ALTER TYPE "PrivacyRequestType" ADD VALUE 'LISTING_REMOVAL';
ALTER TYPE "PrivacyRequestType" ADD VALUE 'CONTENT_COMPLAINT';

ALTER TABLE "privacy_requests"
  ADD COLUMN "reference" TEXT,
  ADD COLUMN "name" TEXT,
  ADD COLUMN "phone" TEXT,
  ADD COLUMN "professional_id" UUID,
  ADD COLUMN "institution_id" UUID,
  ADD COLUMN "outcome_note" TEXT;

CREATE UNIQUE INDEX "privacy_requests_reference_key" ON "privacy_requests"("reference");

ALTER TABLE "privacy_requests" ADD CONSTRAINT "privacy_requests_professional_id_fkey" FOREIGN KEY ("professional_id") REFERENCES "professionals"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "privacy_requests" ADD CONSTRAINT "privacy_requests_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- At most one listing per request.
ALTER TABLE "privacy_requests" ADD CONSTRAINT "privacy_requests_one_subject" CHECK (num_nonnulls("professional_id", "institution_id") <= 1);
