-- AlterTable
ALTER TABLE "Match" ADD COLUMN     "proposedBy" TEXT,
ADD COLUMN     "proposedScore" JSONB,
ADD COLUMN     "scoreDispute" BOOLEAN NOT NULL DEFAULT false;

