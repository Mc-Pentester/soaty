CREATE TYPE "RefundCaseStatus" AS ENUM ('PENDING_REVIEW', 'APPROVED', 'SUBMITTED', 'REFUNDED', 'REJECTED', 'FAILED');

CREATE TABLE "RefundCase" (
  "id" TEXT NOT NULL,
  "paymentAttemptId" TEXT NOT NULL,
  "duplicateOfAttemptId" TEXT NOT NULL,
  "providerTransactionId" TEXT NOT NULL,
  "amountMinor" BIGINT NOT NULL,
  "currency" "Currency" NOT NULL,
  "status" "RefundCaseStatus" NOT NULL DEFAULT 'PENDING_REVIEW',
  "reason" TEXT NOT NULL DEFAULT 'DUPLICATE_PAYMENT',
  "assignedToId" TEXT,
  "decisionReason" TEXT,
  "providerRefundReference" TEXT,
  "proofReference" TEXT,
  "resolutionNotes" TEXT,
  "reviewedById" TEXT,
  "approvedAt" TIMESTAMP(3),
  "submittedAt" TIMESTAMP(3),
  "resolvedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "RefundCase_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "RefundCase_paymentAttemptId_fkey" FOREIGN KEY ("paymentAttemptId") REFERENCES "PaymentAttempt"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "RefundCase_duplicateOfAttemptId_fkey" FOREIGN KEY ("duplicateOfAttemptId") REFERENCES "PaymentAttempt"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "RefundCase_paymentAttemptId_key" ON "RefundCase"("paymentAttemptId");
CREATE UNIQUE INDEX "RefundCase_providerTransactionId_key" ON "RefundCase"("providerTransactionId");
CREATE UNIQUE INDEX "RefundCase_providerRefundReference_key" ON "RefundCase"("providerRefundReference");
CREATE INDEX "RefundCase_status_createdAt_idx" ON "RefundCase"("status", "createdAt");
CREATE INDEX "RefundCase_assignedToId_status_idx" ON "RefundCase"("assignedToId", "status");
