-- Times a file has been measured without a result that could be stored, and the moment before
-- which it is not measured again: together they bound and space out the retries.
ALTER TABLE "media_assets" ADD COLUMN "measurement_attempts" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "media_assets" ADD COLUMN "measurement_retry_at" TIMESTAMP(3);
