CREATE TYPE "ExpenseApprovalStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

CREATE TABLE "ExpenseApproval" (
  "id" TEXT NOT NULL,
  "expenseId" TEXT NOT NULL,
  "status" "ExpenseApprovalStatus" NOT NULL DEFAULT 'PENDING',
  "submittedById" TEXT,
  "decidedById" TEXT,
  "decisionReason" TEXT,
  "decidedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ExpenseApproval_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "ExpenseApproval_expenseId_key" ON "ExpenseApproval"("expenseId");
CREATE INDEX "ExpenseApproval_status_createdAt_idx" ON "ExpenseApproval"("status", "createdAt");
CREATE INDEX "ExpenseApproval_submittedById_createdAt_idx" ON "ExpenseApproval"("submittedById", "createdAt");
CREATE INDEX "ExpenseApproval_decidedById_decidedAt_idx" ON "ExpenseApproval"("decidedById", "decidedAt");

ALTER TABLE "ExpenseApproval" ADD CONSTRAINT "ExpenseApproval_expenseId_fkey" FOREIGN KEY ("expenseId") REFERENCES "Expense"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ExpenseApproval" ADD CONSTRAINT "ExpenseApproval_submittedById_fkey" FOREIGN KEY ("submittedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ExpenseApproval" ADD CONSTRAINT "ExpenseApproval_decidedById_fkey" FOREIGN KEY ("decidedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Preserve the accounting treatment of historical expenses while requiring approval for all new entries.
INSERT INTO "ExpenseApproval" ("id", "expenseId", "status", "decisionReason", "decidedAt")
SELECT 'legacy-' || "id", "id", 'APPROVED', 'Écriture antérieure au workflow de validation', "createdAt"
FROM "Expense";

ALTER TABLE "ExpenseApproval" ADD CONSTRAINT "ExpenseApproval_decision_state_check" CHECK (
  ("status" = 'PENDING' AND "decidedById" IS NULL AND "decidedAt" IS NULL AND "decisionReason" IS NULL)
  OR ("status" IN ('APPROVED', 'REJECTED') AND "decidedAt" IS NOT NULL AND "decisionReason" IS NOT NULL)
);
