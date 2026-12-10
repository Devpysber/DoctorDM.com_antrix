-- Callback leads can be saved before an SMS provider exists: the phone is then unverified
-- (NULL) and staff confirm the request by calling.
ALTER TABLE "leads" ALTER COLUMN "phone_verified_at" DROP NOT NULL;

-- Look-ups for the per-number limit on unverified leads.
CREATE INDEX "leads_patient_phone_created_at_idx" ON "leads"("patient_phone", "created_at");
