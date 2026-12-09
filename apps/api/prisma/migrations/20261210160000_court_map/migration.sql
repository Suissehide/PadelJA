-- AlterTable
ALTER TABLE "Court" ADD COLUMN     "mapVertical" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "mapX" INTEGER,
ADD COLUMN     "mapY" INTEGER;

