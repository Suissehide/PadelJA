-- Choix d'espace à la première connexion (« Tu viens pour… » : jouer ou organiser)
-- CreateEnum
CREATE TYPE "AccountSpace" AS ENUM ('PLAYER', 'CLUB');

-- AlterTable
ALTER TABLE "User" ADD COLUMN "chosenSpace" "AccountSpace";
