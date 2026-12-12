-- Corbeille des tournois : suppression récupérable 30 jours
ALTER TABLE "Tournament" ADD COLUMN "deletedAt" TIMESTAMP(3),
ADD COLUMN "deletedById" TEXT,
ADD COLUMN "deleteReason" TEXT;

CREATE INDEX "Tournament_clubId_deletedAt_idx" ON "Tournament"("clubId", "deletedAt");
