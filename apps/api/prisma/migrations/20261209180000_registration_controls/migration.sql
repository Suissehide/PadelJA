-- AlterTable
ALTER TABLE "Event" ADD COLUMN     "minPairWeight" INTEGER;

-- AlterTable
ALTER TABLE "Registration" ADD COLUMN     "validationReasons" TEXT[] DEFAULT ARRAY[]::TEXT[];

