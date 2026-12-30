-- CreateEnum
CREATE TYPE "KpiAssignmentStatus" AS ENUM ('ACTIVE', 'ENDED');

-- AlterEnum
ALTER TYPE "NotificationType" ADD VALUE 'KPI_NO_COURSE_FOUND';

-- CreateTable
CREATE TABLE "KpiAssignment" (
    "id" TEXT NOT NULL,
    "kpiId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "personalTarget" DECIMAL(14,4) NOT NULL,
    "status" "KpiAssignmentStatus" NOT NULL DEFAULT 'ACTIVE',
    "assignedById" TEXT,
    "endedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "KpiAssignment_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "KpiAssignment_kpiId_userId_key" ON "KpiAssignment"("kpiId", "userId");

-- CreateIndex
CREATE INDEX "KpiAssignment_userId_status_idx" ON "KpiAssignment"("userId", "status");

-- AddForeignKey
ALTER TABLE "KpiAssignment" ADD CONSTRAINT "KpiAssignment_kpiId_fkey" FOREIGN KEY ("kpiId") REFERENCES "Kpi"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "KpiAssignment" ADD CONSTRAINT "KpiAssignment_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "KpiAssignment" ADD CONSTRAINT "KpiAssignment_assignedById_fkey" FOREIGN KEY ("assignedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Backfill: every non-admin with a department gets each active department KPI
-- they are not excluded from. Personal target copies the KPI's current target.
INSERT INTO "KpiAssignment" ("id", "kpiId", "userId", "personalTarget", "status", "assignedById", "endedAt", "createdAt", "updatedAt")
SELECT
    'bf' || md5(k."id" || ':' || u."id"),
    k."id",
    u."id",
    k."target",
    'ACTIVE',
    NULL,
    NULL,
    CURRENT_TIMESTAMP,
    CURRENT_TIMESTAMP
FROM "User" u
INNER JOIN "Kpi" k ON k."departmentId" = u."departmentId" AND k."status" = 'ACTIVE'
WHERE u."role" <> 'ADMIN'
  AND u."departmentId" IS NOT NULL
  AND NOT EXISTS (
    SELECT 1
    FROM "KpiExclusion" e
    WHERE e."kpiId" = k."id" AND e."userId" = u."id"
  )
  AND NOT EXISTS (
    SELECT 1
    FROM "KpiAssignment" a
    WHERE a."kpiId" = k."id" AND a."userId" = u."id"
  );
