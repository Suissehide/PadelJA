-- Annuler ou reporter un tournoi, avec remboursement en masse (PJA-125)
-- AlterEnum
ALTER TYPE "TournamentStatus" ADD VALUE 'CANCELLED';

-- AlterTable
ALTER TABLE "Event" ADD COLUMN     "cancelReason" TEXT,
ADD COLUMN     "cancelledAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "Payment" ADD COLUMN     "refundDueAt" TIMESTAMP(3),
ADD COLUMN     "refundError" TEXT,
ADD COLUMN     "refundReason" TEXT;

-- AlterTable
ALTER TABLE "Registration" ADD COLUMN     "postponeAskedAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "RegistrationShare" ADD COLUMN     "postponeConfirmedAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "Tournament" ADD COLUMN     "cancelReason" TEXT,
ADD COLUMN     "cancelledAt" TIMESTAMP(3),
ADD COLUMN     "postponeReason" TEXT,
ADD COLUMN     "postponedAt" TIMESTAMP(3),
ADD COLUMN     "postponedFrom" DATE;
