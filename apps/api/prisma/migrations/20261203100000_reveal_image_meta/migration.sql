-- The size of the photo of the surprise, so that its frame takes the photo's proportion. Written by
-- the media module, like the size in a card's payload; null until it arrives.
ALTER TABLE "gifts" ADD COLUMN "reveal_image_meta" JSONB;

-- A surprise saved before this already has its photo's size, stored with the file on upload.
UPDATE "gifts" AS g
SET "reveal_image_meta" = m."measurement" -> 'imageMeta'
FROM "media_assets" AS m
WHERE g."reveal_image_url" IS NOT NULL
  AND m."gift_id" = g."id"
  AND g."reveal_image_url" LIKE '%/' || m."storage_key"
  AND jsonb_typeof(m."measurement" -> 'imageMeta') = 'object';
