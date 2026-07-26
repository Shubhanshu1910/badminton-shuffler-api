-- CreateEnum
CREATE TYPE "SkillLevel" AS ENUM ('BEGINNER', 'INTERMEDIATE', 'ADVANCED', 'EXPERT');

-- CreateEnum
CREATE TYPE "SkillMode" AS ENUM ('NONE', 'BALANCED', 'SIMILAR');

-- AlterTable: add nullable named skill level alongside the legacy Int column
ALTER TABLE "Player" ADD COLUMN "skill" "SkillLevel";

-- AlterTable: session skill matchmaking mode
ALTER TABLE "Session" ADD COLUMN "skillMode" "SkillMode" NOT NULL DEFAULT 'NONE';

-- Backfill named skill from the legacy 1-5 integer:
--   1 -> BEGINNER, 2 -> INTERMEDIATE, 3 -> INTERMEDIATE (old default),
--   4 -> ADVANCED, 5 -> EXPERT.
-- The historical default was 3, so all existing players map to INTERMEDIATE
-- unless they were explicitly set otherwise.
UPDATE "Player" SET "skill" = CASE
  WHEN "skillLevel" <= 1 THEN 'BEGINNER'::"SkillLevel"
  WHEN "skillLevel" = 2 THEN 'INTERMEDIATE'::"SkillLevel"
  WHEN "skillLevel" = 3 THEN 'INTERMEDIATE'::"SkillLevel"
  WHEN "skillLevel" = 4 THEN 'ADVANCED'::"SkillLevel"
  ELSE 'EXPERT'::"SkillLevel"
END;
