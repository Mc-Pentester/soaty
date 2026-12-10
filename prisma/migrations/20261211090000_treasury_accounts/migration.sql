CREATE TYPE "TreasuryAccountType" AS ENUM ('CASH', 'BANK', 'MOBILE_MONEY');
CREATE TYPE "TreasuryAdjustmentDirection" AS ENUM ('INCREASE', 'DECREASE');

CREATE TABLE "TreasuryAccount" (
  "id" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "type" "TreasuryAccountType" NOT NULL,
  "currency" "Currency" NOT NULL,
  "openingBalanceMinor" BIGINT NOT NULL,
  "active" BOOLEAN NOT NULL DEFAULT true,
  "createdById" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "TreasuryAccount_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "TreasuryAccount_openingBalance_check" CHECK ("openingBalanceMinor" >= 0)
);

CREATE TABLE "TreasuryAdjustment" (
  "id" TEXT NOT NULL,
  "accountId" TEXT NOT NULL,
  "direction" "TreasuryAdjustmentDirection" NOT NULL,
  "amountMinor" BIGINT NOT NULL,
  "occurredAt" TIMESTAMP(3) NOT NULL,
  "reason" TEXT NOT NULL,
  "reference" TEXT,
  "recordedById" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "TreasuryAdjustment_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "TreasuryAdjustment_amount_check" CHECK ("amountMinor" > 0)
);

CREATE INDEX "TreasuryAccount_active_currency_createdAt_idx" ON "TreasuryAccount"("active", "currency", "createdAt");
CREATE INDEX "TreasuryAdjustment_accountId_occurredAt_createdAt_idx" ON "TreasuryAdjustment"("accountId", "occurredAt", "createdAt");
CREATE INDEX "TreasuryAdjustment_recordedById_createdAt_idx" ON "TreasuryAdjustment"("recordedById", "createdAt");

ALTER TABLE "TreasuryAccount" ADD CONSTRAINT "TreasuryAccount_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "TreasuryAdjustment" ADD CONSTRAINT "TreasuryAdjustment_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "TreasuryAccount"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "TreasuryAdjustment" ADD CONSTRAINT "TreasuryAdjustment_recordedById_fkey" FOREIGN KEY ("recordedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
