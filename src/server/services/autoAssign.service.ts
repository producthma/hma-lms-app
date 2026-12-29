import type { Prisma } from "@prisma/client";

import { endOfZonedDay } from "@/server/lib/trainingRules";
import { planAutoAssign, type AutoAssignSkip } from "@/server/lib/autoAssignRules";

export type AutoAssignResult = {
  created: number;
  skipped: Array<AutoAssignSkip & { scoreId: string }>;
  emails: Array<{ id: string; mandatory: boolean }>;
};

export async function runAutoAssign(
  tx: Prisma.TransactionClient,
  scoreId: string,
  input: { now: Date; syncRunId?: string },
): Promise<AutoAssignResult> {
  const written = await tx.kpiScore.findUnique({
    where: { id: scoreId },
    include: { kpi: true, user: { select: { id: true, name: true, status: true, managerId: true } } },
  });
  if (!written) {
    return { created: 0, skipped: [], emails: [] };
  }
  const latest = await tx.kpiScore.findFirst({
    where: { kpiId: written.kpiId, userId: written.userId },
    orderBy: { cycleStart: "desc" },
  });
  const recent = latest
    ? await tx.kpiScore.findMany({
        where: { kpiId: written.kpiId, userId: written.userId, cycleStart: { lte: latest.cycleStart } },
        orderBy: { cycleStart: "desc" },
        take: written.kpi.ruleConsecutiveCycles,
      })
    : [];
  const [excluded, mappings, active, prior] = await Promise.all([
    tx.kpiExclusion.findUnique({ where: { kpiId_userId: { kpiId: written.kpiId, userId: written.userId } } }),
    tx.kpiCourseMapping.findMany({ where: { kpiId: written.kpiId }, include: { course: { select: { id: true, status: true, title: true } } } }),
    tx.assignment.findMany({
      where: { userId: written.userId, status: { in: ["ASSIGNED", "IN_PROGRESS", "PENDING_REVIEW"] } },
      select: { courseId: true },
    }),
    latest
      ? tx.assignment.findMany({ where: { triggeringScoreId: latest.id }, select: { courseId: true } })
      : Promise.resolve([]),
  ]);
  const plan = planAutoAssign({
    kpiStatus: written.kpi.status,
    userStatus: written.user.status,
    excluded: Boolean(excluded),
    frequency: written.kpi.frequency,
    consecutiveCycles: written.kpi.ruleConsecutiveCycles,
    latest: latest ? snap(latest) : null,
    recent: recent.map(snap),
    courses: mappings.map((mapping) => ({ id: mapping.course.id, status: mapping.course.status })),
    activeCourseIds: active.map((row) => row.courseId),
    assignedForScoreCourseIds: prior.map((row) => row.courseId),
    now: input.now,
  });
  if (!latest || plan.assignCourseIds.length === 0) {
    return { created: 0, skipped: plan.skipped.map((item) => ({ ...item, scoreId: latest?.id ?? scoreId })), emails: [] };
  }
  const deadline = deadlineAfter(input.now, written.kpi.ruleDeadlineDays);
  let created = 0;
  const emails: Array<{ id: string; mandatory: boolean }> = [];
  for (const courseId of plan.assignCourseIds) {
    try {
      await tx.assignment.create({
        data: {
          userId: written.userId,
          courseId,
          source: "KPI_AUTO",
          triggeringKpiId: written.kpiId,
          triggeringScoreId: latest.id,
          deadline,
          mandatory: written.kpi.ruleMandatory,
          status: "ASSIGNED",
        },
      });
      created += 1;
    } catch (error) {
      if (!isUniqueConflict(error)) {
        throw error;
      }
      plan.skipped.push({ courseId, reason: "ALREADY_ACTIVE" });
    }
  }
  if (created > 0) {
    const courseWord = created === 1 ? "training" : "trainings";
    const employeeNotice = await createNotice(tx, {
      userId: written.userId,
      title: "Training assigned",
      body: `${created} ${courseWord} assigned for ${written.kpi.name}.`,
      link: "/training",
      dedupeKey: `ASSIGNMENT_CREATED:${latest.id}`,
    });
    if (employeeNotice) {
      emails.push({ id: employeeNotice, mandatory: written.kpi.ruleMandatory });
    }
    if (written.user.managerId) {
      const managerNotice = await createNotice(tx, {
        userId: written.user.managerId,
        title: "Training auto-assigned",
        body: `${created} ${courseWord} auto-assigned to ${written.user.name} for KPI ${written.kpi.name}.`,
        link: "/manager/assignments",
        dedupeKey: `ASSIGNMENT_CREATED_MANAGER:${latest.id}`,
      });
      if (managerNotice) {
        emails.push({ id: managerNotice, mandatory: true });
      }
    }
    await tx.auditLog.create({
      data: {
        action: "ASSIGNMENT_AUTO_CREATED",
        entityType: "KpiScore",
        entityId: latest.id,
        after: { created, kpiId: written.kpiId, userId: written.userId },
      },
    });
  }
  return { created, skipped: plan.skipped.map((item) => ({ ...item, scoreId: latest.id })), emails };
}

function snap(score: { id: string; cycleKey: string; achievementPct: { toString(): string }; thresholdAtTime: number; status: "ON_TRACK" | "AT_RISK" | "CRITICAL" }) {
  return {
    id: score.id,
    cycleKey: score.cycleKey,
    achievementPct: Number(score.achievementPct),
    thresholdAtTime: score.thresholdAtTime,
    status: score.status,
  };
}

function deadlineAfter(now: Date, days: number): Date {
  const target = new Date(now.getTime() + days * 86_400_000);
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).format(target);
  return endOfZonedDay(parts);
}

function isUniqueConflict(error: unknown): boolean {
  return Boolean(error && typeof error === "object" && "code" in error && error.code === "P2002");
}

async function createNotice(
  tx: Prisma.TransactionClient,
  data: { userId: string; title: string; body: string; link: string; dedupeKey: string },
) {
  try {
    const row = await tx.notification.create({ data: { ...data, type: "ASSIGNMENT_CREATED" } });
    return row.id;
  } catch (error) {
    if (!isUniqueConflict(error)) {
      throw error;
    }
    return null;
  }
}
