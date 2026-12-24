-- AlterTable
ALTER TABLE "Registration" ADD COLUMN "locale" TEXT NOT NULL DEFAULT 'fr';

-- AlterTable
ALTER TABLE "PushToken" ADD COLUMN "locale" TEXT NOT NULL DEFAULT 'fr';
