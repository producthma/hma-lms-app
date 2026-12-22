import { Prisma } from "@prisma/client";

import { fillImpactSlots, impactDelta } from "@/server/lib/impactRules";

export async function createImpactOnCompletion(tx: Prisma.TransactionClient, assignmentId: string): Promise<void> {
  const assignment = await tx.assignment.findUnique({ where: { id: assignmentId } });
  if (!assignment?.triggeringKpiId || !assignment.completedAt) {
    return;
  }
  if (assignment.source !== "KPI_AUTO" && assignment.source !== "MANAGER") {
    return;
  }
  const existing = await tx.impactRecord.findUnique({ where: { assignmentId } });
  if (existing) {
    return;
  }
  const baseline = assignment.triggeringScoreId
    ? await tx.kpiScore.findUnique({ where: { id: assignment.triggeringScoreId } })
    : await tx.kpiScore.findFirst({
        where: { userId: assignment.userId, kpiId: assignment.triggeringKpiId, cycleEnd: { lte: assignment.completedAt } },
        orderBy: { cycleStart: "desc" },
      });
  if (!baseline) {
    return;
  }
  await tx.impactRecord.create({
    data: {
      assignmentId,
      kpiId: assignment.triggeringKpiId,
      userId: assignment.userId,
      baselineScoreId: baseline.id,
      baselineAchievementPct: baseline.achievementPct,
      completedAt: assignment.completedAt,
    },
  });
}

export async function recomputeImpact(tx: Prisma.TransactionClient, userId: string, kpiId: string): Promise<void> {
  const records = await tx.impactRecord.findMany({ where: { userId, kpiId } });
  const scores = await tx.kpiScore.findMany({
    where: { userId, kpiId },
    orderBy: { cycleStart: "asc" },
  });
  const snaps = scores.map((score) => ({
    id: score.id,
    cycleStart: score.cycleStart,
    cycleEnd: score.cycleEnd,
    achievementPct: Number(score.achievementPct),
  }));
  for (const record of records) {
    const baseline = scores.find((score) => score.id === record.baselineScoreId);
    const slots = fillImpactSlots(record.completedAt, snaps);
    await tx.impactRecord.update({
      where: { id: record.id },
      data: {
        baselineAchievementPct: baseline ? baseline.achievementPct : record.baselineAchievementPct,
        after1ScoreId: slots.after1ScoreId,
        after1AchievementPct: slots.after1AchievementPct == null ? null : new Prisma.Decimal(slots.after1AchievementPct),
        after2ScoreId: slots.after2ScoreId,
        after2AchievementPct: slots.after2AchievementPct == null ? null : new Prisma.Decimal(slots.after2AchievementPct),
      },
    });
  }
}

export function impactView(record: {
  baselineAchievementPct: { toString(): string } | number;
  after1AchievementPct: { toString(): string } | number | null;
  after2AchievementPct: { toString(): string } | number | null;
}) {
  const baseline = Number(record.baselineAchievementPct);
  const after1 = record.after1AchievementPct == null ? null : Number(record.after1AchievementPct);
  const after2 = record.after2AchievementPct == null ? null : Number(record.after2AchievementPct);
  return {
    baseline,
    after1,
    after2,
    delta1: impactDelta(baseline, after1),
    delta2: impactDelta(baseline, after2),
    waiting: after1 == null,
  };
}
