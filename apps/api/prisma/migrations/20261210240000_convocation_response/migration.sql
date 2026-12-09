-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "ConvocationChannel" ADD VALUE 'ONSITE';
ALTER TYPE "ConvocationChannel" ADD VALUE 'PHONE';

-- AlterTable
ALTER TABLE "Convocation" ADD COLUMN     "comment" TEXT,
ADD COLUMN     "respondedAt" TIMESTAMP(3),
ADD COLUMN     "response" TEXT;

