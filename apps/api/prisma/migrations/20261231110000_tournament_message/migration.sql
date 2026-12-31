-- CreateTable
CREATE TABLE "TournamentMessage" (
    "id" TEXT NOT NULL,
    "tournamentId" TEXT NOT NULL,
    "userId" TEXT,
    "kind" TEXT NOT NULL,
    "minutes" INTEGER,
    "place" TEXT,
    "text" TEXT NOT NULL DEFAULT '',
    "audience" TEXT NOT NULL,
    "eventLabel" TEXT,
    "slotAt" TIMESTAMP(3),
    "channels" TEXT[],
    "bannerUntil" TIMESTAMP(3),
    "clientRef" TEXT NOT NULL,
    "teamIds" TEXT[],
    "doneTeamIds" TEXT[],
    "emails" INTEGER NOT NULL DEFAULT 0,
    "sms" INTEGER NOT NULL DEFAULT 0,
    "pushes" INTEGER,
    "failures" INTEGER NOT NULL DEFAULT 0,
    "smsIssue" TEXT,
    "sentAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TournamentMessage_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "TournamentMessage_clientRef_key" ON "TournamentMessage"("clientRef");

-- CreateIndex
CREATE INDEX "TournamentMessage_tournamentId_createdAt_idx" ON "TournamentMessage"("tournamentId", "createdAt");

-- AddForeignKey
ALTER TABLE "TournamentMessage" ADD CONSTRAINT "TournamentMessage_tournamentId_fkey" FOREIGN KEY ("tournamentId") REFERENCES "Tournament"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TournamentMessage" ADD CONSTRAINT "TournamentMessage_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

