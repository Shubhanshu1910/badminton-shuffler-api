-- CreateEnum
CREATE TYPE "RotationType" AS ENUM ('ROUND_ROBIN', 'FCFS');

-- AlterTable
ALTER TABLE "Session" ADD COLUMN     "rotationType" "RotationType" NOT NULL DEFAULT 'ROUND_ROBIN';
