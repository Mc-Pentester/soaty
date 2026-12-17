CREATE TABLE "OfflineDraft" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "draftId" TEXT NOT NULL,
    "ciphertext" TEXT NOT NULL,
    "iv" TEXT NOT NULL,
    "keyVersion" INTEGER NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "OfflineDraft_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "OfflineSyncReceipt" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "idempotencyKey" TEXT NOT NULL,
    "payloadHash" TEXT NOT NULL,
    "result" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "OfflineSyncReceipt_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "OfflineDraft_userId_type_draftId_key"
ON "OfflineDraft"("userId", "type", "draftId");
CREATE INDEX "OfflineDraft_userId_updatedAt_idx"
ON "OfflineDraft"("userId", "updatedAt");
CREATE UNIQUE INDEX "OfflineSyncReceipt_userId_idempotencyKey_key"
ON "OfflineSyncReceipt"("userId", "idempotencyKey");
CREATE INDEX "OfflineSyncReceipt_userId_createdAt_idx"
ON "OfflineSyncReceipt"("userId", "createdAt");

ALTER TABLE "OfflineDraft"
ADD CONSTRAINT "OfflineDraft_userId_fkey"
FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "OfflineSyncReceipt"
ADD CONSTRAINT "OfflineSyncReceipt_userId_fkey"
FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
