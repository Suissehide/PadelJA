-- CreateTable
CREATE TABLE "Animation" (
    "id" TEXT NOT NULL,
    "clubId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "format" TEXT NOT NULL,
    "teams" BOOLEAN NOT NULL DEFAULT false,
    "courts" INTEGER NOT NULL,
    "mixRounds" INTEGER NOT NULL DEFAULT 3,
    "roundMinutes" INTEGER NOT NULL DEFAULT 15,
    "units" JSONB NOT NULL,
    "rounds" JSONB NOT NULL DEFAULT '[]',
    "finished" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Animation_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Animation_code_key" ON "Animation"("code");

-- CreateIndex
CREATE INDEX "Animation_clubId_date_idx" ON "Animation"("clubId", "date");

-- AddForeignKey
ALTER TABLE "Animation" ADD CONSTRAINT "Animation_clubId_fkey" FOREIGN KEY ("clubId") REFERENCES "Club"("id") ON DELETE CASCADE ON UPDATE CASCADE;

