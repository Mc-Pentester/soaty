ALTER TYPE "UserRole" ADD VALUE 'PARTNER';
CREATE TYPE "PartnerDocumentCategory" AS ENUM ('PROJECT', 'PUBLIC_REPORT');

CREATE TABLE "PartnerInvitation" (
  "id" TEXT NOT NULL,
  "email" TEXT NOT NULL,
  "tokenHash" TEXT NOT NULL,
  "invitedById" TEXT NOT NULL,
  "acceptedById" TEXT,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "acceptedAt" TIMESTAMP(3),
  "revokedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "PartnerInvitation_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "PartnerInvitation_tokenHash_key" ON "PartnerInvitation"("tokenHash");
CREATE UNIQUE INDEX "PartnerInvitation_acceptedById_key" ON "PartnerInvitation"("acceptedById");
CREATE INDEX "PartnerInvitation_email_createdAt_idx" ON "PartnerInvitation"("email", "createdAt");
CREATE INDEX "PartnerInvitation_expiresAt_acceptedAt_revokedAt_idx" ON "PartnerInvitation"("expiresAt", "acceptedAt", "revokedAt");
ALTER TABLE "PartnerInvitation" ADD CONSTRAINT "PartnerInvitation_invitedById_fkey" FOREIGN KEY ("invitedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PartnerInvitation" ADD CONSTRAINT "PartnerInvitation_acceptedById_fkey" FOREIGN KEY ("acceptedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "PartnerDocument" (
  "id" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "description" TEXT,
  "category" "PartnerDocumentCategory" NOT NULL,
  "projectName" TEXT,
  "campaignId" TEXT,
  "programId" TEXT,
  "storageKey" TEXT NOT NULL,
  "originalName" TEXT NOT NULL,
  "mimeType" TEXT NOT NULL,
  "sizeBytes" INTEGER NOT NULL,
  "sha256" TEXT NOT NULL,
  "uploadedById" TEXT NOT NULL,
  "publishedAt" TIMESTAMP(3),
  "archivedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "PartnerDocument_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "PartnerDocument_storageKey_key" ON "PartnerDocument"("storageKey");
CREATE INDEX "PartnerDocument_category_publishedAt_archivedAt_createdAt_idx" ON "PartnerDocument"("category", "publishedAt", "archivedAt", "createdAt");
CREATE INDEX "PartnerDocument_campaignId_idx" ON "PartnerDocument"("campaignId");
CREATE INDEX "PartnerDocument_programId_idx" ON "PartnerDocument"("programId");
ALTER TABLE "PartnerDocument" ADD CONSTRAINT "PartnerDocument_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "Campaign"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "PartnerDocument" ADD CONSTRAINT "PartnerDocument_programId_fkey" FOREIGN KEY ("programId") REFERENCES "HumanitarianProgram"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "PartnerDocument" ADD CONSTRAINT "PartnerDocument_uploadedById_fkey" FOREIGN KEY ("uploadedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
