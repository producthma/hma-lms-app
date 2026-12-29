-- CreateTable
CREATE TABLE "KpiResultDraft" (
    "id" TEXT NOT NULL,
    "kpiId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "departmentId" TEXT NOT NULL,
    "cycleKey" TEXT NOT NULL,
    "value" DECIMAL(14,4) NOT NULL,
    "note" TEXT,
    "enteredById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "KpiResultDraft_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "KpiResultDraft_kpiId_userId_cycleKey_key" ON "KpiResultDraft"("kpiId", "userId", "cycleKey");

-- CreateIndex
CREATE INDEX "KpiResultDraft_departmentId_cycleKey_idx" ON "KpiResultDraft"("departmentId", "cycleKey");

-- AddForeignKey
ALTER TABLE "KpiResultDraft" ADD CONSTRAINT "KpiResultDraft_kpiId_fkey" FOREIGN KEY ("kpiId") REFERENCES "Kpi"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "KpiResultDraft" ADD CONSTRAINT "KpiResultDraft_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "KpiResultDraft" ADD CONSTRAINT "KpiResultDraft_enteredById_fkey" FOREIGN KEY ("enteredById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
