ALTER TABLE "ExpenseApproval"
  DROP CONSTRAINT IF EXISTS "ExpenseApproval_decision_state_check";

ALTER TABLE "ExpenseApproval"
  ADD CONSTRAINT "ExpenseApproval_decision_state_check" CHECK (
    ("status" = 'PENDING' AND "decidedById" IS NULL AND "decidedAt" IS NULL AND "decisionReason" IS NULL)
    OR ("status" IN ('APPROVED', 'REJECTED', 'CHANGES_REQUESTED')
        AND "decidedById" IS NOT NULL
        AND "decidedAt" IS NOT NULL AND "decisionReason" IS NOT NULL)
  );
