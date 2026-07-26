-- CreateEnum
CREATE TYPE "PlayerAvailability" AS ENUM ('AVAILABLE', 'RESTING', 'LEFT');

-- AlterTable
ALTER TABLE "SessionPlayer" ADD COLUMN "availability" "PlayerAvailability" NOT NULL DEFAULT 'AVAILABLE';

-- CreateIndex
CREATE INDEX "SessionPlayer_sessionId_availability_idx" ON "SessionPlayer"("sessionId", "availability");
