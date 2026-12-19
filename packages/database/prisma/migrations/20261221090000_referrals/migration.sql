-- CreateEnum
CREATE TYPE "ReferralStatus" AS ENUM ('SIGNED_UP', 'QUALIFIED', 'HELD', 'REJECTED');

-- CreateEnum
CREATE TYPE "ReferralAudience" AS ENUM ('PROFESSIONAL', 'INSTITUTION', 'PATIENT');

-- CreateEnum
CREATE TYPE "ReferralRewardKind" AS ENUM ('PRO_MONTHS', 'POINTS');

-- CreateEnum
CREATE TYPE "ReferralRewardStatus" AS ENUM ('PENDING', 'GRANTED', 'REVOKED');

-- CreateTable
CREATE TABLE "referral_codes" (
    "user_id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "leaderboard_opt_out" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "referral_codes_pkey" PRIMARY KEY ("user_id")
);

-- CreateTable
CREATE TABLE "referral_clicks_daily" (
    "day" DATE NOT NULL,
    "referrer_user_id" UUID NOT NULL,
    "channel" TEXT NOT NULL,
    "clicks" INTEGER NOT NULL DEFAULT 0,
    "shares" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "referral_clicks_daily_pkey" PRIMARY KEY ("day","referrer_user_id","channel")
);

-- CreateTable
CREATE TABLE "referrals" (
    "id" UUID NOT NULL,
    "referrer_user_id" UUID NOT NULL,
    "referred_user_id" UUID,
    "email_key" TEXT NOT NULL,
    "phone_normalized" TEXT,
    "status" "ReferralStatus" NOT NULL DEFAULT 'SIGNED_UP',
    "audience" "ReferralAudience",
    "channel" TEXT,
    "signup_ip_hash" TEXT,
    "hold_reason" TEXT,
    "decision_note" TEXT,
    "decided_by_id" UUID,
    "decided_at" TIMESTAMPTZ(6),
    "qualified_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "referrals_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "referral_rewards" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "referral_id" UUID,
    "rule_key" TEXT NOT NULL,
    "kind" "ReferralRewardKind" NOT NULL,
    "amount" INTEGER NOT NULL,
    "status" "ReferralRewardStatus" NOT NULL DEFAULT 'PENDING',
    "subscription_id" UUID,
    "note" TEXT,
    "decided_by_id" UUID,
    "decided_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "referral_rewards_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "referral_codes_code_key" ON "referral_codes"("code");

-- CreateIndex
CREATE INDEX "referral_clicks_daily_referrer_user_id_day_idx" ON "referral_clicks_daily"("referrer_user_id", "day");

-- CreateIndex
CREATE UNIQUE INDEX "referrals_referred_user_id_key" ON "referrals"("referred_user_id");

-- CreateIndex
CREATE UNIQUE INDEX "referrals_email_key_key" ON "referrals"("email_key");

-- CreateIndex
CREATE INDEX "referrals_referrer_user_id_status_idx" ON "referrals"("referrer_user_id", "status");

-- CreateIndex
CREATE INDEX "referrals_status_created_at_idx" ON "referrals"("status", "created_at");

-- CreateIndex
CREATE INDEX "referral_rewards_status_created_at_idx" ON "referral_rewards"("status", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "referral_rewards_user_id_rule_key_key" ON "referral_rewards"("user_id", "rule_key");

-- AddForeignKey
ALTER TABLE "referral_codes" ADD CONSTRAINT "referral_codes_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "referral_clicks_daily" ADD CONSTRAINT "referral_clicks_daily_referrer_user_id_fkey" FOREIGN KEY ("referrer_user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "referrals" ADD CONSTRAINT "referrals_referrer_user_id_fkey" FOREIGN KEY ("referrer_user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "referrals" ADD CONSTRAINT "referrals_referred_user_id_fkey" FOREIGN KEY ("referred_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "referrals" ADD CONSTRAINT "referrals_decided_by_id_fkey" FOREIGN KEY ("decided_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "referral_rewards" ADD CONSTRAINT "referral_rewards_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "referral_rewards" ADD CONSTRAINT "referral_rewards_referral_id_fkey" FOREIGN KEY ("referral_id") REFERENCES "referrals"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "referral_rewards" ADD CONSTRAINT "referral_rewards_decided_by_id_fkey" FOREIGN KEY ("decided_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "referral_rewards" ADD CONSTRAINT "referral_rewards_subscription_id_fkey" FOREIGN KEY ("subscription_id") REFERENCES "subscriptions"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- An account cannot refer itself.
ALTER TABLE "referrals" ADD CONSTRAINT "referrals_not_self_chk"
  CHECK ("referred_user_id" IS NULL OR "referred_user_id" <> "referrer_user_id");
-- A phone number counts once among verified referrals ("same phone counted once").
CREATE UNIQUE INDEX "referrals_phone_qualified_key" ON "referrals"("phone_normalized")
  WHERE "status" = 'QUALIFIED' AND "phone_normalized" IS NOT NULL;
ALTER TABLE "referral_codes" ADD CONSTRAINT "referral_codes_code_chk"
  CHECK ("code" ~ '^[A-HJKMNP-Z2-9]{8}$');
ALTER TABLE "referral_rewards" ADD CONSTRAINT "referral_rewards_amount_chk" CHECK ("amount" > 0);
ALTER TABLE "referral_clicks_daily" ADD CONSTRAINT "referral_clicks_daily_counts_chk"
  CHECK ("clicks" >= 0 AND "shares" >= 0);

-- Referral permission. The live database is not re-seeded, so the row is added here
-- (idempotent; the seed upserts the same rows).
INSERT INTO "permissions" ("id", "code", "description") VALUES
  (gen_random_uuid(), 'referrals.manage', 'Review referrals, grant or revoke referral rewards and edit the referral programme')
ON CONFLICT ("code") DO NOTHING;

INSERT INTO "role_permissions" ("role_id", "permission_id")
SELECT r."id", p."id" FROM "roles" r JOIN "permissions" p ON p."code" = 'referrals.manage'
WHERE r."code" IN ('SUPER_ADMINISTRATOR', 'OPERATIONS_MANAGER', 'SALES_MANAGER')
ON CONFLICT DO NOTHING;
