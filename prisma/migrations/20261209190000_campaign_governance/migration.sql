CREATE TYPE "CampaignStatus" AS ENUM ('DRAFT', 'PENDING_APPROVAL', 'APPROVED', 'PUBLISHED', 'SUSPENDED', 'COMPLETED', 'ARCHIVED');

ALTER TABLE "Campaign"
  ADD COLUMN "slug" TEXT,
  ADD COLUMN "summary" TEXT,
  ADD COLUMN "category" TEXT,
  ADD COLUMN "location" TEXT,
  ADD COLUMN "beneficiarySummary" TEXT,
  ADD COLUMN "coverImageUrl" TEXT,
  ADD COLUMN "galleryUrls" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN "featured" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "status" "CampaignStatus" NOT NULL DEFAULT 'DRAFT',
  ADD COLUMN "submittedAt" TIMESTAMP(3),
  ADD COLUMN "approvedAt" TIMESTAMP(3),
  ADD COLUMN "publishedAt" TIMESTAMP(3),
  ADD COLUMN "suspendedAt" TIMESTAMP(3),
  ADD COLUMN "completedAt" TIMESTAMP(3),
  ADD COLUMN "archivedAt" TIMESTAMP(3);

-- Existing active campaigns remain public during rollout.
UPDATE "Campaign"
SET "status" = 'PUBLISHED', "publishedAt" = COALESCE("createdAt", CURRENT_TIMESTAMP)
WHERE "active" = true;

CREATE UNIQUE INDEX "Campaign_slug_key" ON "Campaign"("slug");
CREATE INDEX "Campaign_status_publishedAt_idx" ON "Campaign"("status", "publishedAt");
CREATE INDEX "Campaign_featured_status_idx" ON "Campaign"("featured", "status");
CREATE INDEX "Donation_campaignId_status_currency_idx" ON "Donation"("campaignId", "status", "currency");
