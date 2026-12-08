ALTER TABLE "AuditLog" ADD COLUMN "donorId" TEXT;

CREATE INDEX "Donor_name_idx" ON "Donor"("name");
CREATE INDEX "Donor_email_idx" ON "Donor"("email");
CREATE INDEX "Donor_phone_idx" ON "Donor"("phone");
CREATE INDEX "AuditLog_donorId_idx" ON "AuditLog"("donorId");

ALTER TABLE "AuditLog"
  ADD CONSTRAINT "AuditLog_donorId_fkey"
  FOREIGN KEY ("donorId") REFERENCES "Donor"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;
