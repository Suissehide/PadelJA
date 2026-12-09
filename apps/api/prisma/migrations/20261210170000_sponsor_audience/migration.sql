-- CreateTable
CREATE TABLE "SponsorStat" (
    "id" TEXT NOT NULL,
    "clubId" TEXT NOT NULL,
    "tournamentId" TEXT NOT NULL,
    "sponsor" TEXT NOT NULL,
    "day" DATE NOT NULL,
    "views" INTEGER NOT NULL DEFAULT 0,
    "tvSeconds" INTEGER NOT NULL DEFAULT 0,
    "clicks" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "SponsorStat_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AudienceDay" (
    "tournamentId" TEXT NOT NULL,
    "day" DATE NOT NULL,
    "visitors" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "AudienceDay_pkey" PRIMARY KEY ("tournamentId","day")
);

-- CreateIndex
CREATE INDEX "SponsorStat_clubId_day_idx" ON "SponsorStat"("clubId", "day");

-- CreateIndex
CREATE UNIQUE INDEX "SponsorStat_clubId_tournamentId_sponsor_day_key" ON "SponsorStat"("clubId", "tournamentId", "sponsor", "day");

