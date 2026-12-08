-- Professionals can say they offer online consultations and link their own booking page.
-- Informational only: DoctorDM does not host, arrange or take payment for consultations.
CREATE TYPE "OnlineConsultMode" AS ENUM ('VIDEO', 'PHONE', 'CHAT');

ALTER TABLE "professionals"
  ADD COLUMN "online_consult_modes" "OnlineConsultMode"[] NOT NULL DEFAULT ARRAY[]::"OnlineConsultMode"[],
  ADD COLUMN "online_consult_url" TEXT;

-- A booking link is only meaningful with at least one mode, and must be https.
ALTER TABLE "professionals" ADD CONSTRAINT "professionals_online_consult_url_chk" CHECK (
  "online_consult_url" IS NULL
  OR ("online_consult_url" ~ '^https://' AND cardinality("online_consult_modes") > 0)
);
