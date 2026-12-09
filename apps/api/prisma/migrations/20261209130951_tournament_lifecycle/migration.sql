-- AlterEnum
ALTER TYPE "TournamentStatus" ADD VALUE 'EXPORTED';

-- AlterTable
ALTER TABLE "Event" ALTER COLUMN "drawFormat" DROP NOT NULL;

-- AlterTable
ALTER TABLE "Tournament" ADD COLUMN     "dayEndsAt" TEXT NOT NULL DEFAULT '22:00',
ADD COLUMN     "dayStartsAt" TEXT NOT NULL DEFAULT '09:00';

-- CreateTable
CREATE TABLE "TournamentLog" (
    "id" TEXT NOT NULL,
    "tournamentId" TEXT NOT NULL,
    "userId" TEXT,
    "action" TEXT NOT NULL,
    "details" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TournamentLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "_CourtToTournament" (
    "A" TEXT NOT NULL,
    "B" TEXT NOT NULL,

    CONSTRAINT "_CourtToTournament_AB_pkey" PRIMARY KEY ("A","B")
);

-- CreateIndex
CREATE INDEX "TournamentLog_tournamentId_createdAt_idx" ON "TournamentLog"("tournamentId", "createdAt");

-- CreateIndex
CREATE INDEX "_CourtToTournament_B_index" ON "_CourtToTournament"("B");

-- AddForeignKey
ALTER TABLE "TournamentLog" ADD CONSTRAINT "TournamentLog_tournamentId_fkey" FOREIGN KEY ("tournamentId") REFERENCES "Tournament"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TournamentLog" ADD CONSTRAINT "TournamentLog_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_CourtToTournament" ADD CONSTRAINT "_CourtToTournament_A_fkey" FOREIGN KEY ("A") REFERENCES "Court"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_CourtToTournament" ADD CONSTRAINT "_CourtToTournament_B_fkey" FOREIGN KEY ("B") REFERENCES "Tournament"("id") ON DELETE CASCADE ON UPDATE CASCADE;
