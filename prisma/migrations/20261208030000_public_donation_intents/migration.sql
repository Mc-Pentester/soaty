CREATE TYPE "DonationIntentStatus" AS ENUM ('OPEN', 'CONTACTED', 'CLOSED');

CREATE TABLE "DonationIntent" (
  "id" TEXT NOT NULL,
  "reference" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "email" TEXT,
  "phone" TEXT,
  "amountMinor" BIGINT NOT NULL,
  "currency" "Currency" NOT NULL,
  "message" TEXT,
  "status" "DonationIntentStatus" NOT NULL DEFAULT 'OPEN',
  "campaignId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "DonationIntent_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "DonationIntent_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "Campaign"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "DonationIntent_reference_key" ON "DonationIntent"("reference");
CREATE INDEX "DonationIntent_status_createdAt_idx" ON "DonationIntent"("status", "createdAt");
CREATE INDEX "DonationIntent_campaignId_idx" ON "DonationIntent"("campaignId");
