ALTER TABLE "Beneficiary" ADD COLUMN "name" TEXT NOT NULL DEFAULT '';
ALTER TABLE "BeneficiaryFamily"
  ADD COLUMN "guardian2Name" TEXT,
  ADD COLUMN "guardian2Phone" TEXT,
  ADD COLUMN "guardian3Name" TEXT,
  ADD COLUMN "guardian3Phone" TEXT;
CREATE INDEX "Beneficiary_name_idx" ON "Beneficiary"("name");
-- Les dossiers existants sont conservés; leur nom pourra être complété progressivement.
