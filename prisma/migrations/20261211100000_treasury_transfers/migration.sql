CREATE TABLE "TreasuryTransfer" (
  "id" TEXT NOT NULL,
  "fromAccountId" TEXT NOT NULL,
  "toAccountId" TEXT NOT NULL,
  "amountMinor" BIGINT NOT NULL,
  "occurredAt" TIMESTAMP(3) NOT NULL,
  "reason" TEXT NOT NULL,
  "reference" TEXT,
  "recordedById" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "TreasuryTransfer_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "TreasuryTransfer_amount_check" CHECK ("amountMinor" > 0),
  CONSTRAINT "TreasuryTransfer_distinct_accounts_check" CHECK ("fromAccountId" <> "toAccountId")
);

CREATE INDEX "TreasuryTransfer_fromAccountId_occurredAt_createdAt_idx" ON "TreasuryTransfer"("fromAccountId", "occurredAt", "createdAt");
CREATE INDEX "TreasuryTransfer_toAccountId_occurredAt_createdAt_idx" ON "TreasuryTransfer"("toAccountId", "occurredAt", "createdAt");
CREATE INDEX "TreasuryTransfer_recordedById_createdAt_idx" ON "TreasuryTransfer"("recordedById", "createdAt");

ALTER TABLE "TreasuryTransfer" ADD CONSTRAINT "TreasuryTransfer_fromAccountId_fkey" FOREIGN KEY ("fromAccountId") REFERENCES "TreasuryAccount"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "TreasuryTransfer" ADD CONSTRAINT "TreasuryTransfer_toAccountId_fkey" FOREIGN KEY ("toAccountId") REFERENCES "TreasuryAccount"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "TreasuryTransfer" ADD CONSTRAINT "TreasuryTransfer_recordedById_fkey" FOREIGN KEY ("recordedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
