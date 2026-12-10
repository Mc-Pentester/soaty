CREATE TYPE "BeneficiaryAgeBand" AS ENUM ('UNDER_5', 'AGE_5_9', 'AGE_10_14', 'AGE_15_17');
CREATE TYPE "HumanitarianProgramType" AS ENUM ('EDUCATION', 'FOOD', 'HEALTH', 'GENERAL');
CREATE TYPE "HumanitarianProgramStatus" AS ENUM ('DRAFT', 'ACTIVE', 'PAUSED', 'COMPLETED', 'ARCHIVED');
CREATE TYPE "ProgramEnrollmentStatus" AS ENUM ('ACTIVE', 'COMPLETED', 'WITHDRAWN');
CREATE TYPE "AssistanceType" AS ENUM ('SCHOOL_KIT', 'FOOD_PACKAGE', 'HEALTH_SUPPORT', 'CASH_ASSISTANCE', 'OTHER');

CREATE TABLE "BeneficiaryFamily" (
 "id" TEXT NOT NULL, "reference" TEXT NOT NULL, "guardianName" TEXT NOT NULL,
 "guardianPhone" TEXT NOT NULL, "locality" TEXT NOT NULL, "householdSize" INTEGER,
 "consentAt" TIMESTAMP(3) NOT NULL, "active" BOOLEAN NOT NULL DEFAULT true,
 "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMP(3) NOT NULL,
 CONSTRAINT "BeneficiaryFamily_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "Beneficiary" (
 "id" TEXT NOT NULL, "reference" TEXT NOT NULL, "familyId" TEXT NOT NULL,
 "ageBand" "BeneficiaryAgeBand" NOT NULL, "gender" TEXT, "active" BOOLEAN NOT NULL DEFAULT true,
 "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMP(3) NOT NULL,
 CONSTRAINT "Beneficiary_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "HumanitarianProgram" (
 "id" TEXT NOT NULL, "reference" TEXT NOT NULL, "title" TEXT NOT NULL,
 "type" "HumanitarianProgramType" NOT NULL, "description" TEXT NOT NULL, "locality" TEXT NOT NULL,
 "status" "HumanitarianProgramStatus" NOT NULL DEFAULT 'DRAFT', "startsAt" TIMESTAMP(3), "endsAt" TIMESTAMP(3),
 "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMP(3) NOT NULL,
 CONSTRAINT "HumanitarianProgram_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "ProgramEnrollment" (
 "id" TEXT NOT NULL, "reference" TEXT NOT NULL, "programId" TEXT NOT NULL, "beneficiaryId" TEXT NOT NULL,
 "status" "ProgramEnrollmentStatus" NOT NULL DEFAULT 'ACTIVE', "enrolledAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 "completedAt" TIMESTAMP(3), "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMP(3) NOT NULL,
 CONSTRAINT "ProgramEnrollment_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "AssistanceDistribution" (
 "id" TEXT NOT NULL, "reference" TEXT NOT NULL, "enrollmentId" TEXT NOT NULL, "programId" TEXT NOT NULL,
 "type" "AssistanceType" NOT NULL, "description" TEXT NOT NULL, "quantity" DECIMAL(12,3) NOT NULL,
 "unit" TEXT NOT NULL, "distributedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 "recordedById" TEXT, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 CONSTRAINT "AssistanceDistribution_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "ImpactAssessment" (
 "id" TEXT NOT NULL, "reference" TEXT NOT NULL, "programId" TEXT NOT NULL, "indicator" TEXT NOT NULL,
 "baselineValue" DECIMAL(14,3), "currentValue" DECIMAL(14,3) NOT NULL, "unit" TEXT NOT NULL,
 "assessedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "notes" TEXT, "recordedById" TEXT,
 "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, CONSTRAINT "ImpactAssessment_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "BeneficiaryFamily_reference_key" ON "BeneficiaryFamily"("reference");
CREATE INDEX "BeneficiaryFamily_guardianName_idx" ON "BeneficiaryFamily"("guardianName");
CREATE INDEX "BeneficiaryFamily_guardianPhone_idx" ON "BeneficiaryFamily"("guardianPhone");
CREATE INDEX "BeneficiaryFamily_locality_idx" ON "BeneficiaryFamily"("locality");
CREATE INDEX "BeneficiaryFamily_active_createdAt_idx" ON "BeneficiaryFamily"("active","createdAt");
CREATE UNIQUE INDEX "Beneficiary_reference_key" ON "Beneficiary"("reference");
CREATE INDEX "Beneficiary_familyId_active_idx" ON "Beneficiary"("familyId","active");
CREATE INDEX "Beneficiary_ageBand_active_idx" ON "Beneficiary"("ageBand","active");
CREATE UNIQUE INDEX "HumanitarianProgram_reference_key" ON "HumanitarianProgram"("reference");
CREATE INDEX "HumanitarianProgram_status_type_idx" ON "HumanitarianProgram"("status","type");
CREATE INDEX "HumanitarianProgram_locality_idx" ON "HumanitarianProgram"("locality");
CREATE UNIQUE INDEX "ProgramEnrollment_reference_key" ON "ProgramEnrollment"("reference");
CREATE UNIQUE INDEX "ProgramEnrollment_programId_beneficiaryId_key" ON "ProgramEnrollment"("programId","beneficiaryId");
CREATE INDEX "ProgramEnrollment_programId_status_idx" ON "ProgramEnrollment"("programId","status");
CREATE INDEX "ProgramEnrollment_beneficiaryId_status_idx" ON "ProgramEnrollment"("beneficiaryId","status");
CREATE UNIQUE INDEX "AssistanceDistribution_reference_key" ON "AssistanceDistribution"("reference");
CREATE INDEX "AssistanceDistribution_programId_distributedAt_idx" ON "AssistanceDistribution"("programId","distributedAt");
CREATE INDEX "AssistanceDistribution_enrollmentId_distributedAt_idx" ON "AssistanceDistribution"("enrollmentId","distributedAt");
CREATE UNIQUE INDEX "ImpactAssessment_reference_key" ON "ImpactAssessment"("reference");
CREATE INDEX "ImpactAssessment_programId_assessedAt_idx" ON "ImpactAssessment"("programId","assessedAt");
ALTER TABLE "Beneficiary" ADD CONSTRAINT "Beneficiary_familyId_fkey" FOREIGN KEY ("familyId") REFERENCES "BeneficiaryFamily"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ProgramEnrollment" ADD CONSTRAINT "ProgramEnrollment_programId_fkey" FOREIGN KEY ("programId") REFERENCES "HumanitarianProgram"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ProgramEnrollment" ADD CONSTRAINT "ProgramEnrollment_beneficiaryId_fkey" FOREIGN KEY ("beneficiaryId") REFERENCES "Beneficiary"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "AssistanceDistribution" ADD CONSTRAINT "AssistanceDistribution_enrollmentId_fkey" FOREIGN KEY ("enrollmentId") REFERENCES "ProgramEnrollment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "AssistanceDistribution" ADD CONSTRAINT "AssistanceDistribution_programId_fkey" FOREIGN KEY ("programId") REFERENCES "HumanitarianProgram"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ImpactAssessment" ADD CONSTRAINT "ImpactAssessment_programId_fkey" FOREIGN KEY ("programId") REFERENCES "HumanitarianProgram"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
