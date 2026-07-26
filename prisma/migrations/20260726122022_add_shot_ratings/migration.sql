-- CreateEnum
CREATE TYPE "ShotType" AS ENUM ('SERVE', 'CLEAR', 'DROP', 'SMASH', 'NET', 'BACKHAND');

-- CreateTable
CREATE TABLE "PlayerShotRating" (
    "id" TEXT NOT NULL,
    "playerId" TEXT NOT NULL,
    "sessionId" TEXT,
    "shot" "ShotType" NOT NULL,
    "rating" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PlayerShotRating_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "PlayerShotRating_playerId_idx" ON "PlayerShotRating"("playerId");

-- CreateIndex
CREATE UNIQUE INDEX "PlayerShotRating_playerId_sessionId_shot_key" ON "PlayerShotRating"("playerId", "sessionId", "shot");

-- AddForeignKey
ALTER TABLE "PlayerShotRating" ADD CONSTRAINT "PlayerShotRating_playerId_fkey" FOREIGN KEY ("playerId") REFERENCES "Player"("id") ON DELETE CASCADE ON UPDATE CASCADE;
