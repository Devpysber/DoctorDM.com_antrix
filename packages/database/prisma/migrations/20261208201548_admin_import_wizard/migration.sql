-- CreateEnum
CREATE TYPE "ImportBatchStatus" AS ENUM ('DRAFT', 'RUNNING', 'COMPLETED', 'FAILED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "ImportChannel" AS ENUM ('CLI', 'ADMIN_UPLOAD', 'GOOGLE_SHEET');

-- AlterEnum
ALTER TYPE "AffiliationStatus" ADD VALUE 'FROM_SOURCE';

-- AlterEnum
ALTER TYPE "ImportRowOutcome" ADD VALUE 'UPDATED_EXISTING';

-- AlterTable
ALTER TABLE "import_batches" ADD COLUMN     "channel" "ImportChannel" NOT NULL DEFAULT 'CLI',
ADD COLUMN     "created_by_id" UUID,
ADD COLUMN     "error" TEXT,
ADD COLUMN     "mapping" JSONB,
ADD COLUMN     "options" JSONB,
ADD COLUMN     "processed_rows" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "source_note" TEXT,
ADD COLUMN     "status" "ImportBatchStatus" NOT NULL DEFAULT 'COMPLETED';

-- AlterTable
ALTER TABLE "import_rows" ADD COLUMN     "previous" JSONB,
ADD COLUMN     "professional_id" UUID;

-- CreateTable
CREATE TABLE "import_uploads" (
    "batch_id" UUID NOT NULL,
    "content" BYTEA NOT NULL,
    "content_type" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "import_uploads_pkey" PRIMARY KEY ("batch_id")
);

-- CreateIndex
CREATE INDEX "import_batches_status_started_at_idx" ON "import_batches"("status", "started_at");

-- CreateIndex
CREATE INDEX "import_rows_professional_id_idx" ON "import_rows"("professional_id");

-- AddForeignKey
ALTER TABLE "import_batches" ADD CONSTRAINT "import_batches_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "import_uploads" ADD CONSTRAINT "import_uploads_batch_id_fkey" FOREIGN KEY ("batch_id") REFERENCES "import_batches"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "import_rows" ADD CONSTRAINT "import_rows_professional_id_fkey" FOREIGN KEY ("professional_id") REFERENCES "professionals"("id") ON DELETE SET NULL ON UPDATE CASCADE;
