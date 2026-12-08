ALTER TABLE "Campaign"
  ADD COLUMN "targetMinor" BIGINT NOT NULL DEFAULT 0,
  ADD COLUMN "targetCurrency" "Currency" NOT NULL DEFAULT 'HTG';

ALTER TABLE "AuditLog" ADD COLUMN "campaignId" TEXT;
CREATE INDEX "AuditLog_campaignId_idx" ON "AuditLog"("campaignId");
ALTER TABLE "AuditLog"
  ADD CONSTRAINT "AuditLog_campaignId_fkey"
  FOREIGN KEY ("campaignId") REFERENCES "Campaign"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;
