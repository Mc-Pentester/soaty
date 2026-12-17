ALTER TABLE "Expense" ADD COLUMN "campaignId" TEXT;
ALTER TABLE "Expense" ADD COLUMN "programId" TEXT;

-- Preserve the analytical scope already carried by existing budget assignments.
UPDATE "Expense" e
SET "campaignId" = b."campaignId",
    "programId" = b."programId"
FROM "Budget" b
WHERE e."budgetId" = b."id";

ALTER TABLE "Expense"
  ADD CONSTRAINT "Expense_scope_check"
  CHECK (NOT ("campaignId" IS NOT NULL AND "programId" IS NOT NULL));

CREATE INDEX "Expense_campaignId_incurredAt_idx" ON "Expense"("campaignId", "incurredAt");
CREATE INDEX "Expense_programId_incurredAt_idx" ON "Expense"("programId", "incurredAt");

ALTER TABLE "Expense"
  ADD CONSTRAINT "Expense_campaignId_fkey"
  FOREIGN KEY ("campaignId") REFERENCES "Campaign"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Expense"
  ADD CONSTRAINT "Expense_programId_fkey"
  FOREIGN KEY ("programId") REFERENCES "HumanitarianProgram"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
