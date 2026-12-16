ALTER TYPE "CampaignStatus" ADD VALUE IF NOT EXISTS 'CHANGES_REQUESTED' BEFORE 'APPROVED';
ALTER TYPE "CampaignStatus" ADD VALUE IF NOT EXISTS 'REJECTED' BEFORE 'APPROVED';

ALTER TABLE "Campaign"
  ADD COLUMN "createdById" TEXT,
  ADD COLUMN "rejectionReason" TEXT;

-- Backfill only when the audit trail contains an explicit campaign CREATE actor.
-- Campaigns without such evidence remain unassigned for an administrator to review.
UPDATE "Campaign" AS campaign
SET "createdById" = (
  SELECT audit."actorId"
  FROM "AuditLog" AS audit
  WHERE audit."entityType" = 'Campaign'
    AND audit."entityId" = campaign."id"
    AND audit."action" = 'CREATE'
    AND audit."actorId" IS NOT NULL
  ORDER BY audit."createdAt" ASC, audit."id" ASC
  LIMIT 1
)
WHERE campaign."createdById" IS NULL
  AND EXISTS (
    SELECT 1
    FROM "AuditLog" AS audit
    WHERE audit."entityType" = 'Campaign'
      AND audit."entityId" = campaign."id"
      AND audit."action" = 'CREATE'
      AND audit."actorId" IS NOT NULL
  );

ALTER TABLE "Campaign"
  ADD CONSTRAINT "Campaign_createdById_fkey"
  FOREIGN KEY ("createdById") REFERENCES "User"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;

CREATE INDEX "Campaign_createdById_status_createdAt_idx"
  ON "Campaign"("createdById", "status", "createdAt");
