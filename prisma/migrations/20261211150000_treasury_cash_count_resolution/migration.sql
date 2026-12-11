CREATE TYPE "TreasuryCashCountResolutionStatus" AS ENUM ('EXPLAINED_NO_ADJUSTMENT', 'ADJUSTMENT_RECORDED');

CREATE TABLE "TreasuryCashCountResolution" (
  "id" TEXT NOT NULL,
  "cashCountId" TEXT NOT NULL,
  "status" "TreasuryCashCountResolutionStatus" NOT NULL,
  "explanation" TEXT NOT NULL,
  "adjustmentId" TEXT,
  "reviewedById" TEXT NOT NULL,
  "reviewedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "TreasuryCashCountResolution_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "TreasuryCashCountResolution_cashCountId_key" ON "TreasuryCashCountResolution"("cashCountId");
CREATE UNIQUE INDEX "TreasuryCashCountResolution_adjustmentId_key" ON "TreasuryCashCountResolution"("adjustmentId");
CREATE INDEX "TreasuryCashCountResolution_status_reviewedAt_idx" ON "TreasuryCashCountResolution"("status", "reviewedAt");
CREATE INDEX "TreasuryCashCountResolution_reviewedById_reviewedAt_idx" ON "TreasuryCashCountResolution"("reviewedById", "reviewedAt");

ALTER TABLE "TreasuryCashCountResolution"
ADD CONSTRAINT "TreasuryCashCountResolution_cashCountId_fkey"
FOREIGN KEY ("cashCountId") REFERENCES "TreasuryCashCount"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "TreasuryCashCountResolution"
ADD CONSTRAINT "TreasuryCashCountResolution_adjustmentId_fkey"
FOREIGN KEY ("adjustmentId") REFERENCES "TreasuryAdjustment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "TreasuryCashCountResolution"
ADD CONSTRAINT "TreasuryCashCountResolution_reviewedById_fkey"
FOREIGN KEY ("reviewedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
