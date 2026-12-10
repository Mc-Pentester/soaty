CREATE TABLE "ExpenseDocument" (
  "id" TEXT NOT NULL,
  "expenseId" TEXT NOT NULL,
  "storageKey" TEXT NOT NULL,
  "originalName" TEXT NOT NULL,
  "mimeType" TEXT NOT NULL,
  "sizeBytes" INTEGER NOT NULL,
  "sha256" TEXT NOT NULL,
  "uploadedById" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ExpenseDocument_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ExpenseDocument_sizeBytes_check" CHECK ("sizeBytes" > 0 AND "sizeBytes" <= 10485760),
  CONSTRAINT "ExpenseDocument_sha256_check" CHECK ("sha256" ~ '^[a-f0-9]{64}$')
);
CREATE UNIQUE INDEX "ExpenseDocument_storageKey_key" ON "ExpenseDocument"("storageKey");
CREATE INDEX "ExpenseDocument_expenseId_createdAt_idx" ON "ExpenseDocument"("expenseId", "createdAt");
CREATE INDEX "ExpenseDocument_uploadedById_createdAt_idx" ON "ExpenseDocument"("uploadedById", "createdAt");
ALTER TABLE "ExpenseDocument" ADD CONSTRAINT "ExpenseDocument_expenseId_fkey" FOREIGN KEY ("expenseId") REFERENCES "Expense"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ExpenseDocument" ADD CONSTRAINT "ExpenseDocument_uploadedById_fkey" FOREIGN KEY ("uploadedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
