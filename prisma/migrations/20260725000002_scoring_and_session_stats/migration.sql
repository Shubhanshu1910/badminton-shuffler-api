-- CreateEnum
CREATE TYPE "ScoringMode" AS ENUM ('SIMPLE', 'DETAILED');

-- AlterTable: Session gains a scoring mode
ALTER TABLE "Session" ADD COLUMN "scoringMode" "ScoringMode" NOT NULL DEFAULT 'SIMPLE';

-- AlterTable: per-session statistics on SessionPlayer
ALTER TABLE "SessionPlayer"
  ADD COLUMN "matchesPlayed" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "matchesWon"    INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "matchesLost"   INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "gamesWon"      INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "gamesLost"     INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "pointsFor"     INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "pointsAgainst" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "roundsRested"  INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "currentStreak" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "longestStreak" INTEGER NOT NULL DEFAULT 0;

-- CreateTable: per-game scores for best-of-N matches
CREATE TABLE "MatchGame" (
    "id" TEXT NOT NULL,
    "matchId" TEXT NOT NULL,
    "gameNumber" INTEGER NOT NULL,
    "teamAScore" INTEGER NOT NULL DEFAULT 0,
    "teamBScore" INTEGER NOT NULL DEFAULT 0,
    "winner" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MatchGame_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "MatchGame_matchId_idx" ON "MatchGame"("matchId");

-- CreateIndex
CREATE UNIQUE INDEX "MatchGame_matchId_gameNumber_key" ON "MatchGame"("matchId", "gameNumber");

-- AddForeignKey
ALTER TABLE "MatchGame" ADD CONSTRAINT "MatchGame_matchId_fkey" FOREIGN KEY ("matchId") REFERENCES "Match"("id") ON DELETE CASCADE ON UPDATE CASCADE;
