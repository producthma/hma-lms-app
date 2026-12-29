-- CreateEnum
CREATE TYPE "DepartmentStatus" AS ENUM ('ACTIVE', 'ARCHIVED');

-- AlterTable
ALTER TABLE "Department" ADD COLUMN "status" "DepartmentStatus" NOT NULL DEFAULT 'ACTIVE';
ALTER TABLE "Department" ADD COLUMN "archivedAt" TIMESTAMP(3);
