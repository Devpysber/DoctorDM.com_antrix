-- CreateEnum
CREATE TYPE "ImportRowOutcome" AS ENUM ('CREATED', 'MATCHED_EXISTING', 'DUPLICATE_IN_BATCH', 'SKIPPED', 'ERROR');

-- CreateTable
CREATE TABLE "import_batches" (
    "id" UUID NOT NULL,
    "data_source_id" UUID NOT NULL,
    "file_name" TEXT NOT NULL,
    "file_sha256" CHAR(64) NOT NULL,
    "dry_run" BOOLEAN NOT NULL DEFAULT false,
    "row_count" INTEGER NOT NULL DEFAULT 0,
    "stats" JSONB,
    "imported_by" TEXT,
    "started_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finished_at" TIMESTAMPTZ(6),

    CONSTRAINT "import_batches_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "import_rows" (
    "id" UUID NOT NULL,
    "batch_id" UUID NOT NULL,
    "row_number" INTEGER NOT NULL,
    "raw" JSONB NOT NULL,
    "normalized" JSONB,
    "external_ref" TEXT,
    "outcome" "ImportRowOutcome" NOT NULL,
    "skip_reason" TEXT,
    "institution_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "import_rows_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "import_batches_file_sha256_idx" ON "import_batches"("file_sha256");

-- CreateIndex
CREATE INDEX "import_rows_external_ref_idx" ON "import_rows"("external_ref");

-- CreateIndex
CREATE INDEX "import_rows_institution_id_idx" ON "import_rows"("institution_id");

-- CreateIndex
CREATE UNIQUE INDEX "import_rows_batch_id_row_number_key" ON "import_rows"("batch_id", "row_number");

-- CreateIndex
CREATE INDEX "record_sources_data_source_id_source_reference_idx" ON "record_sources"("data_source_id", "source_reference");

-- AddForeignKey
ALTER TABLE "import_batches" ADD CONSTRAINT "import_batches_data_source_id_fkey" FOREIGN KEY ("data_source_id") REFERENCES "data_sources"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "import_rows" ADD CONSTRAINT "import_rows_batch_id_fkey" FOREIGN KEY ("batch_id") REFERENCES "import_batches"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "import_rows" ADD CONSTRAINT "import_rows_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE SET NULL ON UPDATE CASCADE;
