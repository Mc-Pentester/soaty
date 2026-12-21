-- Link recurring sponsorship commitments to existing child beneficiaries.
-- Nullable to preserve all existing general/program commitments.
ALTER TABLE "RecurringDonation"
ADD COLUMN "beneficiaryId" TEXT;

CREATE INDEX "RecurringDonation_beneficiaryId_status_idx"
ON "RecurringDonation"("beneficiaryId", "status");

ALTER TABLE "RecurringDonation"
ADD CONSTRAINT "RecurringDonation_beneficiaryId_fkey"
FOREIGN KEY ("beneficiaryId") REFERENCES "Beneficiary"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;
