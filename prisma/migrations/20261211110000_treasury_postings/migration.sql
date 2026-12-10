-- Record actual movement of validated donations and approved expense payments.
CREATE TABLE "TreasuryDonationAllocation" (
  "id" TEXT NOT NULL,
  "donationId" TEXT NOT NULL,
  "accountId" TEXT NOT NULL,
  "amountMinor" BIGINT NOT NULL,
  "allocatedAt" TIMESTAMP(3) NOT NULL,
  "reason" TEXT NOT NULL,
  "recordedById" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "TreasuryDonationAllocation_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "TreasuryDonationAllocation_amount_check" CHECK ("amountMinor" > 0)
);

CREATE TABLE "TreasuryExpensePayment" (
  "id" TEXT NOT NULL,
  "expenseId" TEXT NOT NULL,
  "accountId" TEXT NOT NULL,
  "amountMinor" BIGINT NOT NULL,
  "paidAt" TIMESTAMP(3) NOT NULL,
  "reason" TEXT NOT NULL,
  "reference" TEXT,
  "recordedById" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "TreasuryExpensePayment_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "TreasuryExpensePayment_amount_check" CHECK ("amountMinor" > 0)
);

CREATE INDEX "TreasuryDonationAllocation_donationId_allocatedAt_createdAt_idx"
  ON "TreasuryDonationAllocation"("donationId", "allocatedAt", "createdAt");
CREATE INDEX "TreasuryDonationAllocation_accountId_allocatedAt_createdAt_idx"
  ON "TreasuryDonationAllocation"("accountId", "allocatedAt", "createdAt");
CREATE INDEX "TreasuryDonationAllocation_recordedById_createdAt_idx"
  ON "TreasuryDonationAllocation"("recordedById", "createdAt");
CREATE INDEX "TreasuryExpensePayment_expenseId_paidAt_createdAt_idx"
  ON "TreasuryExpensePayment"("expenseId", "paidAt", "createdAt");
CREATE INDEX "TreasuryExpensePayment_accountId_paidAt_createdAt_idx"
  ON "TreasuryExpensePayment"("accountId", "paidAt", "createdAt");
CREATE INDEX "TreasuryExpensePayment_recordedById_createdAt_idx"
  ON "TreasuryExpensePayment"("recordedById", "createdAt");

ALTER TABLE "TreasuryDonationAllocation"
  ADD CONSTRAINT "TreasuryDonationAllocation_donationId_fkey"
  FOREIGN KEY ("donationId") REFERENCES "Donation"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "TreasuryDonationAllocation"
  ADD CONSTRAINT "TreasuryDonationAllocation_accountId_fkey"
  FOREIGN KEY ("accountId") REFERENCES "TreasuryAccount"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "TreasuryDonationAllocation"
  ADD CONSTRAINT "TreasuryDonationAllocation_recordedById_fkey"
  FOREIGN KEY ("recordedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "TreasuryExpensePayment"
  ADD CONSTRAINT "TreasuryExpensePayment_expenseId_fkey"
  FOREIGN KEY ("expenseId") REFERENCES "Expense"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "TreasuryExpensePayment"
  ADD CONSTRAINT "TreasuryExpensePayment_accountId_fkey"
  FOREIGN KEY ("accountId") REFERENCES "TreasuryAccount"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "TreasuryExpensePayment"
  ADD CONSTRAINT "TreasuryExpensePayment_recordedById_fkey"
  FOREIGN KEY ("recordedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
