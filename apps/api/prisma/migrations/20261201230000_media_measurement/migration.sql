-- What the media module measured in a stored file. Null until it has been measured.
ALTER TABLE "media_assets" ADD COLUMN "measurement" JSONB;
