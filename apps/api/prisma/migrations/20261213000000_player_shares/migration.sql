-- Tarifs par joueur, parts de paiement par joueur, inscription en solo
-- CreateEnum
CREATE TYPE "RateKind" AS ENUM ('MEMBER', 'YOUTH', 'OTHER');

-- AlterEnum
ALTER TYPE "RegistrationStatus" ADD VALUE 'SOLO';

-- AlterTable
ALTER TABLE "Payment" ADD COLUMN     "shareId" TEXT;

-- CreateTable
CREATE TABLE "EventRate" (
    "id" TEXT NOT NULL,
    "eventId" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "kind" "RateKind" NOT NULL DEFAULT 'OTHER',
    "priceCents" INTEGER NOT NULL,
    "position" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "EventRate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RegistrationShare" (
    "id" TEXT NOT NULL,
    "registrationId" TEXT NOT NULL,
    "playerId" TEXT NOT NULL,
    "rateId" TEXT,
    "rateManual" BOOLEAN NOT NULL DEFAULT false,
    "priceCents" INTEGER NOT NULL,
    "email" TEXT,
    "payToken" TEXT NOT NULL,
    "remindedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RegistrationShare_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "EventRate_eventId_idx" ON "EventRate"("eventId");

-- CreateIndex
CREATE UNIQUE INDEX "RegistrationShare_payToken_key" ON "RegistrationShare"("payToken");

-- CreateIndex
CREATE UNIQUE INDEX "RegistrationShare_registrationId_playerId_key" ON "RegistrationShare"("registrationId", "playerId");

-- AddForeignKey
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_shareId_fkey" FOREIGN KEY ("shareId") REFERENCES "RegistrationShare"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EventRate" ADD CONSTRAINT "EventRate_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "Event"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RegistrationShare" ADD CONSTRAINT "RegistrationShare_registrationId_fkey" FOREIGN KEY ("registrationId") REFERENCES "Registration"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RegistrationShare" ADD CONSTRAINT "RegistrationShare_playerId_fkey" FOREIGN KEY ("playerId") REFERENCES "Player"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RegistrationShare" ADD CONSTRAINT "RegistrationShare_rateId_fkey" FOREIGN KEY ("rateId") REFERENCES "EventRate"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- Le prix d'une épreuve devient un prix par joueur : moitié de l'ancien prix par paire (arrondi au centime supérieur)
UPDATE "Event" SET "priceCents" = CEIL("priceCents" / 2.0)::int WHERE "priceCents" > 0;

-- Une part par joueur pour les inscriptions existantes, au plein tarif
INSERT INTO "RegistrationShare" ("id", "registrationId", "playerId", "priceCents", "payToken", "updatedAt")
SELECT 'sh' || md5(r."id" || m."playerId"), r."id", m."playerId", e."priceCents",
       replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', ''), CURRENT_TIMESTAMP
FROM "Registration" r
JOIN "Event" e ON e."id" = r."eventId"
JOIN "TeamMember" m ON m."teamId" = r."teamId";
