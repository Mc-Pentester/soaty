-- Support individual child sponsorship without publishing beneficiary identities.
-- Pledges and donation intents are assigned to an existing beneficiary by authorized staff.
ALTER TYPE "RecurringPurpose" ADD VALUE 'INDIVIDUAL_SPONSORSHIP';

CREATE TYPE "DonationIntentPurpose" AS ENUM (
  'GENERAL',
  'CAMPAIGN',
  'PROGRAM_SPONSORSHIP',
  'INDIVIDUAL_SPONSORSHIP'
);

ALTER TABLE "DonationIntent"
  ADD COLUMN "purpose" "DonationIntentPurpose" NOT NULL DEFAULT 'GENERAL',
  ADD COLUMN "beneficiaryId" TEXT;

ALTER TABLE "Donation"
  ADD COLUMN "beneficiaryId" TEXT,
  ADD COLUMN "purpose" "DonationIntentPurpose" NOT NULL DEFAULT 'GENERAL';

-- Preserve the historical meaning of records already linked to a campaign.
UPDATE "DonationIntent"
SET "purpose" = 'CAMPAIGN'
WHERE "campaignId" IS NOT NULL;

UPDATE "Donation"
SET "purpose" = 'CAMPAIGN'
WHERE "campaignId" IS NOT NULL;

CREATE INDEX "DonationIntent_beneficiaryId_status_idx"
  ON "DonationIntent"("beneficiaryId", "status");

CREATE INDEX "Donation_beneficiaryId_status_idx"
  ON "Donation"("beneficiaryId", "status");

ALTER TABLE "DonationIntent"
  ADD CONSTRAINT "DonationIntent_beneficiaryId_fkey"
  FOREIGN KEY ("beneficiaryId") REFERENCES "Beneficiary"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Donation"
  ADD CONSTRAINT "Donation_beneficiaryId_fkey"
  FOREIGN KEY ("beneficiaryId") REFERENCES "Beneficiary"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;
