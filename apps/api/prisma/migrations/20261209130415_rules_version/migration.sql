-- AlterTable
ALTER TABLE "Tournament" ADD COLUMN     "rulesVersion" TEXT NOT NULL DEFAULT '2026-2027';
ALTER TABLE "Tournament" ALTER COLUMN "rulesVersion" DROP DEFAULT;
