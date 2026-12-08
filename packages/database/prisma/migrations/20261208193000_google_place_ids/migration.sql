-- AlterTable
ALTER TABLE "institution_branches" ADD COLUMN     "google_place_checked_at" TIMESTAMPTZ(6),
ADD COLUMN     "google_place_id" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "institution_branches_google_place_id_key" ON "institution_branches"("google_place_id");

