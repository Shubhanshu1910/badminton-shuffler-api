-- CreateEnum
CREATE TYPE "GameMode" AS ENUM ('SINGLES', 'DOUBLES');

-- AlterTable
ALTER TABLE "Session" ADD COLUMN "gameMode" "GameMode" NOT NULL DEFAULT 'DOUBLES';
