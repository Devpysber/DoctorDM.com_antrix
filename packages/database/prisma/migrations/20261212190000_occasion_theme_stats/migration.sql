-- Occasion themes: daily counts only (no visitor identifiers). Settings live in system_settings.
-- CreateTable
CREATE TABLE "occasion_stats_daily" (
    "day" DATE NOT NULL,
    "occasion_key" TEXT NOT NULL,
    "metric" TEXT NOT NULL,
    "count" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "occasion_stats_daily_pkey" PRIMARY KEY ("day","occasion_key","metric")
);
