CREATE TYPE "DonationLanguage" AS ENUM ('FR', 'HT', 'EN');
ALTER TABLE "DonationIntent" ADD COLUMN "language" "DonationLanguage" NOT NULL DEFAULT 'FR';
