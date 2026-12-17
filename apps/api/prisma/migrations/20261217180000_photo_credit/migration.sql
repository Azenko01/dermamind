-- Credit of the imported photo (image_url) and its optional local copy in data/images/ (DECISIONS D-84).
-- AlterTable
ALTER TABLE "products" ADD COLUMN     "obf_image" TEXT,
ADD COLUMN     "photo_license" TEXT,
ADD COLUMN     "photo_source" TEXT,
ADD COLUMN     "photo_source_url" TEXT;

-- photos imported before this migration
UPDATE "products"
SET "photo_source" = 'Open Beauty Facts',
    "photo_license" = 'CC BY-SA',
    "photo_source_url" = 'https://world.openbeautyfacts.org/product/' || COALESCE("barcode", "user_barcode")
WHERE "image_url" LIKE 'https://images.openbeautyfacts.org/%'
  AND COALESCE("barcode", "user_barcode") IS NOT NULL;
