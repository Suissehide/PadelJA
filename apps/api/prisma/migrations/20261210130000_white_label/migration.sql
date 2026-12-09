-- AlterTable
ALTER TABLE "Club" ADD COLUMN     "customDomain" TEXT,
ADD COLUMN     "hidePoweredBy" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "subdomain" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "Club_subdomain_key" ON "Club"("subdomain");

-- CreateIndex
CREATE UNIQUE INDEX "Club_customDomain_key" ON "Club"("customDomain");

