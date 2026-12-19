-- Email addresses that asked not to receive DoctorDM marketing or outreach email. Filled from the
-- public /unsubscribe/ page (outreach emails link there) and checked before automated sales email.
CREATE TABLE "email_opt_outs" (
    "id" UUID NOT NULL,
    "email_normalized" TEXT NOT NULL,
    "source" TEXT NOT NULL DEFAULT 'unsubscribe_page',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "email_opt_outs_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "email_opt_outs_email_normalized_key" ON "email_opt_outs"("email_normalized");

-- Stored lower-case and trimmed, so lookups match however the address was typed.
ALTER TABLE "email_opt_outs" ADD CONSTRAINT "email_opt_outs_email_normalized_chk"
  CHECK ("email_normalized" = lower(btrim("email_normalized")) AND "email_normalized" LIKE '%_@_%');
