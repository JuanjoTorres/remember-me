-- The look of the recipient experience (owner's decision, 2026-12-01). Every existing gift gets the
-- free direction, which is also the default of a new one.
CREATE TYPE "ArtDirection" AS ENUM ('PAPER_CUT', 'WINTER_NOTEBOOK', 'MIDNIGHT_POST');

ALTER TABLE "gifts" ADD COLUMN "art_direction" "ArtDirection" NOT NULL DEFAULT 'WINTER_NOTEBOOK';
