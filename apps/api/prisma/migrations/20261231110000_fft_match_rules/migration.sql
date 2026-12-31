-- AlterTable
ALTER TABLE "Tournament" ADD COLUMN "fftMinFormats" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "Tournament" ADD COLUMN "fftNewBalls" BOOLEAN NOT NULL DEFAULT true;

-- AlterTable
ALTER TABLE "Match" ADD COLUMN "matchFormat" TEXT;
