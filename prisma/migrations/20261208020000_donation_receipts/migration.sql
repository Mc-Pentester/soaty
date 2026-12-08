ALTER TABLE "Donation"
  ADD COLUMN "finalReceiptNumber" TEXT,
  ADD COLUMN "receiptIssuedAt" TIMESTAMP(3);

CREATE UNIQUE INDEX "Donation_finalReceiptNumber_key"
  ON "Donation"("finalReceiptNumber");
