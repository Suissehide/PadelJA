-- AlterTable
ALTER TABLE "Registration" ADD COLUMN     "forfeitJustified" BOOLEAN,
ADD COLUMN     "forfeitReason" TEXT,
ADD COLUMN     "forfeitedAt" TIMESTAMP(3);
