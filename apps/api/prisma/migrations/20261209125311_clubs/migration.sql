-- AlterEnum
ALTER TYPE "ClubRole" ADD VALUE 'ASSISTANT';

-- AlterTable
ALTER TABLE "Club" ADD COLUMN     "address" TEXT,
ADD COLUMN     "dpaAcceptedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN     "dpaAcceptedById" TEXT,
ADD COLUMN     "dpaVersion" TEXT NOT NULL DEFAULT 'legacy',
ADD COLUMN     "logoUrl" TEXT,
ADD COLUMN     "openingHours" TEXT;

-- Clubs existants : contrat réputé accepté à la migration ; ensuite, aucune valeur par défaut
ALTER TABLE "Club" ALTER COLUMN "dpaAcceptedAt" DROP DEFAULT, ALTER COLUMN "dpaVersion" DROP DEFAULT;

-- AlterTable
ALTER TABLE "Court" ADD COLUMN     "lighting" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "Invitation" (
    "id" TEXT NOT NULL,
    "clubId" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "role" "ClubRole" NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "invitedById" TEXT,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "acceptedAt" TIMESTAMP(3),
    "revokedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Invitation_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Invitation_tokenHash_key" ON "Invitation"("tokenHash");

-- CreateIndex
CREATE INDEX "Invitation_clubId_idx" ON "Invitation"("clubId");

-- AddForeignKey
ALTER TABLE "Invitation" ADD CONSTRAINT "Invitation_clubId_fkey" FOREIGN KEY ("clubId") REFERENCES "Club"("id") ON DELETE CASCADE ON UPDATE CASCADE;
