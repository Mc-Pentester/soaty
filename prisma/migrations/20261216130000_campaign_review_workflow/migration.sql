ALTER TYPE "CampaignStatus" ADD VALUE IF NOT EXISTS 'CHANGES_REQUESTED';
ALTER TYPE "CampaignStatus" ADD VALUE IF NOT EXISTS 'REJECTED';

ALTER TABLE "Campaign"
  ADD COLUMN "createdById" TEXT,
  ADD COLUMN "rejectionReason" TEXT;

ALTER TABLE "Campaign"
  ADD CONSTRAINT "Campaign_createdById_fkey"
  FOREIGN KEY ("createdById") REFERENCES "User"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;

CREATE INDEX "Campaign_createdById_status_createdAt_idx"
  ON "Campaign"("createdById", "status", "createdAt");
