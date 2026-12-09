-- AlterTable
ALTER TABLE "Tournament" ADD COLUMN     "jaExpenses" JSONB;

-- CreateTable
CREATE TABLE "Incident" (
    "id" TEXT NOT NULL,
    "tournamentId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "matchId" TEXT,
    "teamId" TEXT,
    "userId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Incident_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Incident_tournamentId_idx" ON "Incident"("tournamentId");

-- AddForeignKey
ALTER TABLE "Incident" ADD CONSTRAINT "Incident_tournamentId_fkey" FOREIGN KEY ("tournamentId") REFERENCES "Tournament"("id") ON DELETE CASCADE ON UPDATE CASCADE;

