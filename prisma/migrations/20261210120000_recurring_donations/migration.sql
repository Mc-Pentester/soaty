CREATE TYPE "RecurringFrequency" AS ENUM ('MONTHLY', 'QUARTERLY', 'YEARLY');
CREATE TYPE "RecurringDonationStatus" AS ENUM ('ACTIVE', 'PAUSED', 'CANCELLED');
CREATE TYPE "RecurringPurpose" AS ENUM ('GENERAL', 'PROGRAM_SPONSORSHIP');

CREATE TABLE "RecurringDonation" (
    "id" TEXT NOT NULL,
    "reference" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT,
    "phone" TEXT,
    "amountMinor" BIGINT NOT NULL,
    "currency" "Currency" NOT NULL,
    "frequency" "RecurringFrequency" NOT NULL,
    "purpose" "RecurringPurpose" NOT NULL DEFAULT 'GENERAL',
    "status" "RecurringDonationStatus" NOT NULL DEFAULT 'ACTIVE',
    "language" "DonationLanguage" NOT NULL DEFAULT 'FR',
    "campaignId" TEXT,
    "consentedAt" TIMESTAMP(3) NOT NULL,
    "nextDueAt" TIMESTAMP(3) NOT NULL,
    "pausedAt" TIMESTAMP(3),
    "cancelledAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "RecurringDonation_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "RecurringDonation_reference_key" ON "RecurringDonation"("reference");
CREATE INDEX "RecurringDonation_status_nextDueAt_idx" ON "RecurringDonation"("status", "nextDueAt");
CREATE INDEX "RecurringDonation_campaignId_status_idx" ON "RecurringDonation"("campaignId", "status");
CREATE INDEX "RecurringDonation_email_idx" ON "RecurringDonation"("email");
CREATE INDEX "RecurringDonation_phone_idx" ON "RecurringDonation"("phone");

ALTER TABLE "RecurringDonation"
ADD CONSTRAINT "RecurringDonation_campaignId_fkey"
FOREIGN KEY ("campaignId") REFERENCES "Campaign"("id") ON DELETE SET NULL ON UPDATE CASCADE;
