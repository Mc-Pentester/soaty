ALTER TYPE "DonationIntentStatus" ADD VALUE 'PAID';

CREATE TYPE "PaymentAttemptStatus" AS ENUM ('PENDING', 'PROCESSING', 'COMPLETED', 'FAILED');
CREATE TYPE "PaymentMethod" AS ENUM ('MONCASH', 'NATCASH');

CREATE TABLE "PaymentAttempt" (
  "id" TEXT NOT NULL,
  "reference" TEXT NOT NULL,
  "provider" TEXT NOT NULL,
  "paymentMethod" "PaymentMethod" NOT NULL,
  "status" "PaymentAttemptStatus" NOT NULL DEFAULT 'PENDING',
  "amountMinor" BIGINT NOT NULL,
  "currency" "Currency" NOT NULL,
  "providerTransactionId" TEXT,
  "providerAmountMinor" BIGINT,
  "providerCurrency" "Currency",
  "paymentUrl" TEXT,
  "failureReason" TEXT,
  "donationIntentId" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  "completedAt" TIMESTAMP(3),
  CONSTRAINT "PaymentAttempt_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "PaymentAttempt_donationIntentId_fkey" FOREIGN KEY ("donationIntentId") REFERENCES "DonationIntent"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "PaymentAttempt_reference_key" ON "PaymentAttempt"("reference");
CREATE UNIQUE INDEX "PaymentAttempt_providerTransactionId_key" ON "PaymentAttempt"("providerTransactionId");
CREATE INDEX "PaymentAttempt_donationIntentId_createdAt_idx" ON "PaymentAttempt"("donationIntentId", "createdAt");
CREATE INDEX "PaymentAttempt_status_createdAt_idx" ON "PaymentAttempt"("status", "createdAt");

ALTER TABLE "Donation" ADD COLUMN "paymentAttemptId" TEXT;
CREATE UNIQUE INDEX "Donation_paymentAttemptId_key" ON "Donation"("paymentAttemptId");
ALTER TABLE "Donation" ADD CONSTRAINT "Donation_paymentAttemptId_fkey" FOREIGN KEY ("paymentAttemptId") REFERENCES "PaymentAttempt"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "ProviderWebhookEvent" (
  "id" TEXT NOT NULL,
  "provider" TEXT NOT NULL,
  "eventType" TEXT NOT NULL,
  "transactionId" TEXT NOT NULL,
  "receivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ProviderWebhookEvent_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "ProviderWebhookEvent_provider_transactionId_idx" ON "ProviderWebhookEvent"("provider", "transactionId");

CREATE TABLE "RateLimitBucket" (
  "key" TEXT NOT NULL,
  "count" INTEGER NOT NULL,
  "resetAt" TIMESTAMP(3) NOT NULL,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "RateLimitBucket_pkey" PRIMARY KEY ("key")
);
CREATE INDEX "RateLimitBucket_resetAt_idx" ON "RateLimitBucket"("resetAt");
