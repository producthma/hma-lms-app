import { Prisma } from "@prisma/client";

import { getCycleBounds } from "@/server/lib/cycles";
import { prisma } from "@/server/lib/db";

import { runAutoAssign, type AutoAssignResult } from "@/server/services/autoAssign.service";
import { recomputeImpact } from "@/server/services/impact.service";
import { deliverEmail, notify } from "@/server/services/notification.service";

import { planKpiSync, scoreNotifications, type KpiSyncPlan } from "./planKpiSync";
import type { SheetTabs } from "./types";

export async function applyKpiSync(input: {
  tabs: SheetTabs;
  syncRunId: string;
  actorId: string | null;
  now: Date;
  writeDefinitions?: boolean;
  writeScores?: boolean;
}): Promise<KpiSyncPlan> {
  const [departments, kpis, scores, employees] = await Promise.all([
    prisma.department.findMany({ select: { id: true, name: true } }),
    prisma.kpi.findMany({
      include: { department: { select: { name: true } }, _count: { select: { scores: true } } },
    }),
    prisma.kpiScore.findMany(),
    prisma.user.findMany({
      select: { id: true, email: true, status: true, department: { select: { name: true } } },
    }),
  ]);
  const plan = planKpiSync({
    kpis: input.tabs.KPIs,
    exclusions: input.tabs.KpiExclusions,
    actuals: input.tabs.Actuals,
    departmentNames: departments.map((department) => department.name),
    dbKpis: kpis.map((kpi) => ({
      id: kpi.id,
      departmentName: kpi.department.name,
      name: kpi.name,
      direction: kpi.direction,
      frequency: kpi.frequency,
      target: Number(kpi.target),
      thresholdPct: kpi.thresholdPct,
      status: kpi.status,
      unit: kpi.unit,
      scoreCount: kpi._count.scores,
    })),
    dbScores: scores.map((score) => ({
      id: score.id,
      kpiId: score.kpiId,
      userId: score.userId,
      cycleKey: score.cycleKey,
      value: Number(score.value),
      targetAtTime: Number(score.targetAtTime),
      thresholdAtTime: score.thresholdAtTime,
      directionAtTime: score.directionAtTime,
    })),
    employees: employees.map((employee) => ({
      id: employee.id,
      email: employee.email,
      departmentName: employee.department?.name ?? null,
      status: employee.status,
    })),
    now: input.now,
  });

  const departmentIds = new Map(departments.map((department) => [department.name.toLowerCase(), department.id]));
  const kpiIds = new Map<string, string>();

  for (const kpi of plan.kpis) {
    const departmentId = departmentIds.get(kpi.departmentName.toLowerCase());
    if (!departmentId) {
      continue;
    }
    if (input.writeDefinitions === false) {
      if (kpi.existingId) {
        kpiIds.set(`${kpi.departmentName.toLowerCase()}::${kpi.name.toLowerCase()}`, kpi.existingId);
      }
      continue;
    }
    const data = {
      name: kpi.name,
      description: kpi.description,
      unit: kpi.unit,
      direction: kpi.direction,
      frequency: kpi.frequency,
      target: new Prisma.Decimal(kpi.target),
      thresholdPct: kpi.thresholdPct,
      status: kpi.status,
      ruleConsecutiveCycles: kpi.consecutiveCycles,
      ruleDeadlineDays: kpi.deadlineDays,
      ruleMandatory: kpi.mandatory,
      weight: kpi.weight === null ? null : new Prisma.Decimal(kpi.weight),
    };
    const previous = kpi.existingId ? kpis.find((item) => item.id === kpi.existingId) : null;
    const saved = kpi.existingId
      ? await prisma.kpi.update({ where: { id: kpi.existingId }, data })
      : await prisma.kpi.create({ data: { ...data, departmentId } });
    const changed = !previous
      || previous.name !== kpi.name
      || previous.description !== kpi.description
      || previous.unit !== kpi.unit
      || previous.direction !== kpi.direction
      || previous.frequency !== kpi.frequency
      || Number(previous.target) !== kpi.target
      || previous.thresholdPct !== kpi.thresholdPct
      || previous.status !== kpi.status
      || previous.ruleConsecutiveCycles !== kpi.consecutiveCycles
      || previous.ruleDeadlineDays !== kpi.deadlineDays
      || previous.ruleMandatory !== kpi.mandatory
      || (previous.weight == null ? null : Number(previous.weight)) !== kpi.weight;
    if (changed) {
      await prisma.auditLog.create({
        data: {
          actorId: input.actorId,
          action: kpi.existingId ? "KPI_UPDATED_BY_SYNC" : "KPI_CREATED_BY_SYNC",
          entityType: "Kpi",
          entityId: saved.id,
          before: previous
            ? { name: previous.name, target: Number(previous.target), status: previous.status }
            : undefined,
          after: { name: kpi.name, target: kpi.target, status: kpi.status },
        },
      });
    }
    kpiIds.set(`${kpi.departmentName.toLowerCase()}::${kpi.name.toLowerCase()}`, saved.id);
  }

  if (input.writeDefinitions !== false) {
    for (const exclusion of plan.exclusions) {
    const kpiId = kpiIds.get(exclusion.kpiKey);
    const user = employees.find((employee) => employee.email === exclusion.userEmail);
    if (!kpiId || !user) {
      continue;
    }
    await prisma.kpiExclusion.upsert({
      where: { kpiId_userId: { kpiId, userId: user.id } },
      update: { reason: exclusion.reason },
      create: { kpiId, userId: user.id, reason: exclusion.reason },
    });
    }
  }

  if (input.writeScores === false) {
    return plan;
  }

  const written: typeof plan.scores = [];
  const autoAssign: AutoAssignResult = { created: 0, skipped: [], emails: [] };
  for (const score of plan.scores) {
    const kpiId = score.kpiId ?? kpiIds.get(score.kpiKey);
    const departmentId = departmentIds.get(score.departmentName.toLowerCase());
    if (!kpiId || !departmentId) {
      continue;
    }
    const bounds = getCycleBounds(score.cycleKey);
    if (score.existingId && !score.changed) {
      continue;
    }
    const saved = await prisma.$transaction(async (tx) => {
      const row = score.existingId
        ? await tx.kpiScore.update({
            where: { id: score.existingId },
            data: {
              value: new Prisma.Decimal(score.value),
              achievementPct: new Prisma.Decimal(score.achievementPct),
              status: score.status,
              note: score.note,
              syncRunId: input.syncRunId,
            },
          })
        : await tx.kpiScore.create({
            data: {
              kpiId,
              userId: score.userId,
              departmentId,
              cycleKey: score.cycleKey,
              cycleStart: bounds.cycleStart,
              cycleEnd: bounds.cycleEnd,
              value: new Prisma.Decimal(score.value),
              targetAtTime: new Prisma.Decimal(score.targetAtTime),
              thresholdAtTime: score.thresholdAtTime,
              directionAtTime: score.directionAtTime,
              achievementPct: new Prisma.Decimal(score.achievementPct),
              status: score.status,
              note: score.note,
              syncRunId: input.syncRunId,
            },
          });
      if (score.changed) {
        await tx.auditLog.create({
          data: {
            actorId: input.actorId,
            action: "SCORE_CHANGED_BY_SYNC",
            entityType: "KpiScore",
            entityId: row.id,
            before: { value: score.previousValue },
            after: { value: score.value, achievementPct: score.achievementPct, status: score.status },
          },
        });
      }
      const assigned = await runAutoAssign(tx, row.id, { now: input.now, syncRunId: input.syncRunId });
      await recomputeImpact(tx, row.userId, row.kpiId);
      return { row, assigned };
    });
    autoAssign.created += saved.assigned.created;
    autoAssign.skipped.push(...saved.assigned.skipped);
    for (const email of saved.assigned.emails) {
      await deliverEmail(email.id, email.mandatory);
    }
    written.push(score);
  }
  plan.autoAssign = autoAssign;

  for (const notice of scoreNotifications(written)) {
    await notify({
      userId: notice.userId,
      type: "KPI_SCORE_RECORDED",
      title: "KPI results recorded",
      body: `${notice.count} KPI result${notice.count === 1 ? " was" : "s were"} recorded.`,
      dedupeKey: `KPI_SCORE_RECORDED:${input.syncRunId}:${notice.userId}`,
    });
  }

  return plan;
}
