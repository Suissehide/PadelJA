-- AlterEnum
ALTER TYPE "RegistrationStatus" ADD VALUE 'QUALIFYING';

-- AlterTable
ALTER TABLE "Event" ADD COLUMN     "blockedSpots" INTEGER NOT NULL DEFAULT 0;
