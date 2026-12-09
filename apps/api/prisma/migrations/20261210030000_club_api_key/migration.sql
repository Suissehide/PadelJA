-- AlterTable
ALTER TABLE "Club" ADD COLUMN     "apiKeyHash" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "Club_apiKeyHash_key" ON "Club"("apiKeyHash");

