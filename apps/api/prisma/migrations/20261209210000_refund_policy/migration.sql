-- AlterTable
ALTER TABLE "Club" ADD COLUMN     "refundDeadlineDays" INTEGER,
ADD COLUMN     "refundRetainedCents" INTEGER NOT NULL DEFAULT 0;

