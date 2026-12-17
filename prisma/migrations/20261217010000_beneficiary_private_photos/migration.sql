ALTER TABLE "Beneficiary"
  ADD COLUMN "photoStorageKey" TEXT,
  ADD COLUMN "photoMimeType" TEXT,
  ADD COLUMN "photoSizeBytes" INTEGER,
  ADD COLUMN "photoSha256" TEXT,
  ADD COLUMN "photoConsentAt" TIMESTAMP(3),
  ADD COLUMN "photoUploadedById" TEXT;

CREATE UNIQUE INDEX "Beneficiary_photoStorageKey_key" ON "Beneficiary"("photoStorageKey");
CREATE INDEX "Beneficiary_photoUploadedById_idx" ON "Beneficiary"("photoUploadedById");

ALTER TABLE "Beneficiary"
  ADD CONSTRAINT "Beneficiary_photoUploadedById_fkey"
  FOREIGN KEY ("photoUploadedById") REFERENCES "User"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "Beneficiary"
  ADD CONSTRAINT "Beneficiary_photo_metadata_check"
  CHECK (
    (
      "photoStorageKey" IS NULL
      AND "photoMimeType" IS NULL
      AND "photoSizeBytes" IS NULL
      AND "photoSha256" IS NULL
      AND "photoConsentAt" IS NULL
      AND "photoUploadedById" IS NULL
    )
    OR
    (
      "photoStorageKey" IS NOT NULL
      AND "photoMimeType" IS NOT NULL
      AND "photoMimeType" IN ('image/jpeg', 'image/png', 'image/webp')
      AND "photoSizeBytes" IS NOT NULL
      AND "photoSizeBytes" > 0
      AND "photoSizeBytes" <= 5242880
      AND "photoSha256" IS NOT NULL
      AND "photoSha256" ~ '^[a-f0-9]{64}$'
      AND "photoConsentAt" IS NOT NULL
    )
  );
