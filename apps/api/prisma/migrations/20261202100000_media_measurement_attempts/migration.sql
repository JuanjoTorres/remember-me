-- Times a file has been measured without a result that could be stored; bounds the retries.
ALTER TABLE "media_assets" ADD COLUMN "measurement_attempts" INTEGER NOT NULL DEFAULT 0;
