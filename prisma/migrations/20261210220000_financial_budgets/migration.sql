ALTER TABLE "Expense" ADD COLUMN "budgetId" TEXT;
ALTER TABLE "AuditLog" ADD COLUMN "budgetId" TEXT;

CREATE TABLE "Budget" (
  "id" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "amountMinor" BIGINT NOT NULL,
  "currency" "Currency" NOT NULL,
  "campaignId" TEXT,
  "programId" TEXT,
  "startsAt" TIMESTAMP(3) NOT NULL,
  "endsAt" TIMESTAMP(3) NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "Budget_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "Budget_amountMinor_check" CHECK ("amountMinor" > 0),
  CONSTRAINT "Budget_scope_check" CHECK (("campaignId" IS NOT NULL)::int + ("programId" IS NOT NULL)::int = 1),
  CONSTRAINT "Budget_period_check" CHECK ("endsAt" > "startsAt")
);

CREATE INDEX "Budget_campaignId_currency_startsAt_endsAt_idx" ON "Budget"("campaignId", "currency", "startsAt", "endsAt");
CREATE INDEX "Budget_programId_currency_startsAt_endsAt_idx" ON "Budget"("programId", "currency", "startsAt", "endsAt");
CREATE INDEX "Expense_budgetId_incurredAt_idx" ON "Expense"("budgetId", "incurredAt");

ALTER TABLE "Budget" ADD CONSTRAINT "Budget_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "Campaign"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Budget" ADD CONSTRAINT "Budget_programId_fkey" FOREIGN KEY ("programId") REFERENCES "HumanitarianProgram"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Expense" ADD CONSTRAINT "Expense_budgetId_fkey" FOREIGN KEY ("budgetId") REFERENCES "Budget"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_budgetId_fkey" FOREIGN KEY ("budgetId") REFERENCES "Budget"("id") ON DELETE SET NULL ON UPDATE CASCADE;
