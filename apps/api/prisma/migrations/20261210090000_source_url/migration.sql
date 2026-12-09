-- AlterEnum
ALTER TYPE "DataSource" ADD VALUE 'EXTENSION';

-- AlterTable
ALTER TABLE "Tournament" ADD COLUMN     "sourceUrl" TEXT;

