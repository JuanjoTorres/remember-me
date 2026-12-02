-- The moment before which a file is not measured again: spaces out the retries. Null when it may
-- be measured at any time, and once its measurement is final.
ALTER TABLE "media_assets" ADD COLUMN "measurement_retry_at" TIMESTAMP(3);
