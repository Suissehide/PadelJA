-- AlterTable
ALTER TABLE "Event" ADD COLUMN     "offerHours" INTEGER NOT NULL DEFAULT 24,
ADD COLUMN     "waitlistOrder" TEXT NOT NULL DEFAULT 'DATE';

-- AlterTable
ALTER TABLE "Registration" ADD COLUMN     "offerExpiresAt" TIMESTAMP(3);

