CREATE TYPE "TreasuryBankStatementStatus" AS ENUM ('OPEN', 'RECONCILED');
CREATE TYPE "TreasuryBankLineDirection" AS ENUM ('CREDIT', 'DEBIT');
CREATE TYPE "TreasuryBankMatchType" AS ENUM ('ADJUSTMENT', 'TRANSFER_IN', 'TRANSFER_OUT', 'DONATION_ALLOCATION', 'EXPENSE_PAYMENT');

CREATE TABLE "TreasuryBankStatement" (
  "id" TEXT NOT NULL,
  "accountId" TEXT NOT NULL,
  "periodStart" TIMESTAMP(3) NOT NULL,
  "periodEnd" TIMESTAMP(3) NOT NULL,
  "openingBalanceMinor" BIGINT NOT NULL,
  "closingBalanceMinor" BIGINT NOT NULL,
  "status" "TreasuryBankStatementStatus" NOT NULL DEFAULT 'OPEN',
  "createdById" TEXT NOT NULL,
  "reconciledAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "TreasuryBankStatement_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "TreasuryBankStatement_period_check" CHECK ("periodStart" <= "periodEnd"),
  CONSTRAINT "TreasuryBankStatement_balances_nonnegative_check" CHECK ("openingBalanceMinor" >= 0 AND "closingBalanceMinor" >= 0)
);

CREATE TABLE "TreasuryBankStatementLine" (
  "id" TEXT NOT NULL,
  "statementId" TEXT NOT NULL,
  "direction" "TreasuryBankLineDirection" NOT NULL,
  "amountMinor" BIGINT NOT NULL,
  "occurredAt" TIMESTAMP(3) NOT NULL,
  "description" TEXT NOT NULL,
  "reference" TEXT,
  "matchedType" "TreasuryBankMatchType",
  "matchedEntryId" TEXT,
  "matchedAt" TIMESTAMP(3),
  "matchedById" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "TreasuryBankStatementLine_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "TreasuryBankStatementLine_amount_check" CHECK ("amountMinor" > 0),
  CONSTRAINT "TreasuryBankStatementLine_match_check" CHECK (("matchedType" IS NULL AND "matchedEntryId" IS NULL AND "matchedAt" IS NULL AND "matchedById" IS NULL) OR ("matchedType" IS NOT NULL AND "matchedEntryId" IS NOT NULL AND "matchedAt" IS NOT NULL AND "matchedById" IS NOT NULL))
);

CREATE INDEX "TreasuryBankStatement_accountId_periodStart_periodEnd_idx" ON "TreasuryBankStatement"("accountId", "periodStart", "periodEnd");
CREATE INDEX "TreasuryBankStatement_status_createdAt_idx" ON "TreasuryBankStatement"("status", "createdAt");
CREATE UNIQUE INDEX "TreasuryBankStatementLine_matchedType_matchedEntryId_key" ON "TreasuryBankStatementLine"("matchedType", "matchedEntryId");
CREATE INDEX "TreasuryBankStatementLine_statementId_occurredAt_idx" ON "TreasuryBankStatementLine"("statementId", "occurredAt");
CREATE INDEX "TreasuryBankStatementLine_matchedType_matchedEntryId_idx" ON "TreasuryBankStatementLine"("matchedType", "matchedEntryId");

ALTER TABLE "TreasuryBankStatement" ADD CONSTRAINT "TreasuryBankStatement_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "TreasuryAccount"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "TreasuryBankStatement" ADD CONSTRAINT "TreasuryBankStatement_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "TreasuryBankStatementLine" ADD CONSTRAINT "TreasuryBankStatementLine_statementId_fkey" FOREIGN KEY ("statementId") REFERENCES "TreasuryBankStatement"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "TreasuryBankStatementLine" ADD CONSTRAINT "TreasuryBankStatementLine_matchedById_fkey" FOREIGN KEY ("matchedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
