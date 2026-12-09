-- CreateTable
CREATE TABLE "Circuit" (
    "id" TEXT NOT NULL,
    "clubId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "scale" INTEGER[],
    "participation" INTEGER NOT NULL DEFAULT 5,
    "qualifiers" INTEGER NOT NULL DEFAULT 8,
    "stageIds" TEXT[],
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Circuit_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Circuit_code_key" ON "Circuit"("code");

-- CreateIndex
CREATE INDEX "Circuit_clubId_idx" ON "Circuit"("clubId");

-- AddForeignKey
ALTER TABLE "Circuit" ADD CONSTRAINT "Circuit_clubId_fkey" FOREIGN KEY ("clubId") REFERENCES "Club"("id") ON DELETE CASCADE ON UPDATE CASCADE;

