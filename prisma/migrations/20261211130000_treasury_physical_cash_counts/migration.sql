CREATE TABLE "TreasuryCashCount" (
    "id" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    "countedAt" TIMESTAMP(3) NOT NULL,
    "expectedBalanceMinor" BIGINT NOT NULL,
    "countedBalanceMinor" BIGINT NOT NULL,
    "differenceMinor" BIGINT NOT NULL,
    "reason" TEXT NOT NULL,
    "recordedById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "TreasuryCashCount_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "TreasuryCashCount_accountId_countedAt_createdAt_idx"
ON "TreasuryCashCount"("accountId", "countedAt", "createdAt");

CREATE INDEX "TreasuryCashCount_recordedById_createdAt_idx"
ON "TreasuryCashCount"("recordedById", "createdAt");

ALTER TABLE "TreasuryCashCount"
ADD CONSTRAINT "TreasuryCashCount_accountId_fkey"
FOREIGN KEY ("accountId") REFERENCES "TreasuryAccount"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "TreasuryCashCount"
ADD CONSTRAINT "TreasuryCashCount_recordedById_fkey"
FOREIGN KEY ("recordedById") REFERENCES "User"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;
