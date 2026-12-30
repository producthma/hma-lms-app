import type { Prisma } from "@prisma/client";

import { planAutoAssign, RECHECK_REMOVE_REASON, type AutoAssignSkip } from "@/server/lib/autoAssignRules";
import { missedPersonalTarget } from "@/server/lib/personKpiRules";
import { endOfZonedDay } from "@/server/lib/trainingRules";

export type AutoAssignResult = {
  created: number;
  removed: number;
  skipped: Array<AutoAssignSkip & { scoreId: string }>;
  emails: Array<{ id: string; mandatory: boolean }>;
  notices: string[];
};

export async function runAutoAssign(
  tx: Prisma.TransactionClient,
  scoreId: string,
  input: { now: Date; syncRunId?: string; recheckEditedCycle?: boolean },
): Promise<AutoAssignResult> {
  const written = await tx.kpiScore.findUnique({
    where: { id: scoreId },
    include: {
      kpi: true,
      user: { select: { id: true, name: true, status: true, managerId: true } },
    },
  });
  if (!written) {
    return empty();
  }

  const latest = await tx.kpiScore.findFirst({
    where: { kpiId: written.kpiId, userId: written.userId },
    orderBy: { cycleStart: "desc" },
  });
  const evaluated = input.recheckEditedCycle ? written : latest;
  if (!evaluated) {
    return empty();
  }

  if (!missedPersonalTarget(Number(evaluated.achievementPct))) {
    const removed = await removeUnstartedAutoCourse(tx, evaluated.id);
    return { created: 0, removed, skipped: [{ courseId: null, reason: "NOT_MISSED", scoreId: evaluated.id }], emails: [], notices: [] };
  }

  const [personal, mappings, held, priorAuto, library] = await Promise.all([
    tx.kpiAssignment.findUnique({
      where: { kpiId_userId: { kpiId: written.kpiId, userId: written.userId } },
    }),
    tx.kpiCourseMapping.findMany({
      where: { kpiId: written.kpiId },
      include: { course: { select: { id: true, status: true, title: true, courseCode: true } } },
    }),
    tx.assignment.findMany({
      where: { userId: written.userId, status: { notIn: ["REMOVED", "CANCELLED"] } },
      select: { courseId: true },
    }),
    tx.assignment.findFirst({
      where: {
        userId: written.userId,
        triggeringScoreId: evaluated.id,
        source: "KPI_AUTO",
        status: { notIn: ["REMOVED", "CANCELLED"] },
      },
      select: { id: true },
    }),
    tx.course.findMany({
      where: { status: "PUBLISHED" },
      select: { id: true, courseCode: true, title: true, description: true, category: true, skillTags: true, status: true },
    }),
  ]);

  const plan = planAutoAssign({
    kpiStatus: written.kpi.status,
    userStatus: written.user.status,
    assigned: personal?.status === "ACTIVE",
    frequency: written.kpi.frequency,
    score: snap(evaluated),
    linkedCourses: mappings.map((mapping) => mapping.course),
    libraryCourses: library,
    heldCourseIds: held.map((row) => row.courseId),
    alreadyAutoForScore: Boolean(priorAuto),
    kpiName: written.kpi.name,
    kpiDescription: written.kpi.description,
    now: input.now,
    applyStaleness: !input.recheckEditedCycle,
  });

  if (plan.assignCourseIds.length === 0) {
    const notices: string[] = [];
    if (plan.noCourse) {
      notices.push(...(await notifyNoCourse(tx, written.user, written.kpi.name, evaluated.cycleKey, evaluated.id)));
    }
    return {
      created: 0,
      removed: 0,
      skipped: plan.skipped.map((item) => ({ ...item, scoreId: evaluated.id })),
      emails: [],
      notices,
    };
  }

  const courseId = plan.assignCourseIds[0]!;
  const deadline = deadlineAfter(input.now, written.kpi.ruleDeadlineDays);
  try {
    await tx.assignment.create({
      data: {
        userId: written.userId,
        courseId,
        source: "KPI_AUTO",
        triggeringKpiId: written.kpiId,
        triggeringScoreId: evaluated.id,
        deadline,
        mandatory: written.kpi.ruleMandatory,
        status: "ASSIGNED",
      },
    });
  } catch (error) {
    if (!isUniqueConflict(error)) {
      throw error;
    }
    const existing = await tx.assignment.findFirst({
      where: { triggeringScoreId: evaluated.id, courseId },
    });
    if (existing?.status === "REMOVED" && existing.startedAt == null) {
      await tx.assignment.update({
        where: { id: existing.id },
        data: { status: "ASSIGNED", removedAt: null, removedReason: null },
      });
    } else {
      return {
        created: 0,
        removed: 0,
        skipped: [{ courseId, reason: "ALREADY_HAS", scoreId: evaluated.id }],
        emails: [],
        notices: [],
      };
    }
  }

  const emails: Array<{ id: string; mandatory: boolean }> = [];
  const employeeNotice = await createNotice(tx, {
    userId: written.userId,
    type: "ASSIGNMENT_CREATED",
    title: "Training assigned",
    body: `1 training assigned for ${written.kpi.name}.`,
    link: "/training",
    dedupeKey: `ASSIGNMENT_CREATED:${evaluated.id}`,
  });
  if (employeeNotice) {
    emails.push({ id: employeeNotice, mandatory: written.kpi.ruleMandatory });
  }
  if (written.user.managerId) {
    const managerNotice = await createNotice(tx, {
      userId: written.user.managerId,
      type: "ASSIGNMENT_CREATED",
      title: "Training auto-assigned",
      body: `1 training auto-assigned to ${written.user.name} for KPI ${written.kpi.name}.`,
      link: "/manager/assignments",
      dedupeKey: `ASSIGNMENT_CREATED_MANAGER:${evaluated.id}`,
    });
    if (managerNotice) {
      emails.push({ id: managerNotice, mandatory: true });
    }
  }
  await tx.auditLog.create({
    data: {
      action: "ASSIGNMENT_AUTO_CREATED",
      entityType: "KpiScore",
      entityId: evaluated.id,
      after: { created: 1, kpiId: written.kpiId, userId: written.userId, cycleKey: evaluated.cycleKey, courseId },
    },
  });
  return { created: 1, removed: 0, skipped: plan.skipped.map((item) => ({ ...item, scoreId: evaluated.id })), emails, notices: [] };
}

async function removeUnstartedAutoCourse(tx: Prisma.TransactionClient, scoreId: string): Promise<number> {
  const rows = await tx.assignment.findMany({
    where: {
      triggeringScoreId: scoreId,
      source: "KPI_AUTO",
      status: "ASSIGNED",
      startedAt: null,
    },
  });
  let removed = 0;
  for (const row of rows) {
    await tx.assignment.update({
      where: { id: row.id },
      data: { status: "REMOVED", removedAt: new Date(), removedReason: RECHECK_REMOVE_REASON },
    });
    await tx.auditLog.create({
      data: {
        action: "ASSIGNMENT_REMOVED",
        entityType: "Assignment",
        entityId: row.id,
        before: { status: row.status },
        after: { status: "REMOVED" },
        reason: RECHECK_REMOVE_REASON,
      },
    });
    removed += 1;
  }
  return removed;
}

async function notifyNoCourse(
  tx: Prisma.TransactionClient,
  user: { id: string; name: string; managerId: string | null },
  kpiName: string,
  cycleKey: string,
  scoreId: string,
): Promise<string[]> {
  const admins = await tx.user.findMany({
    where: { role: "ADMIN", status: "ACTIVE" },
    select: { id: true },
  });
  const recipients = new Set<string>(admins.map((admin) => admin.id));
  if (user.managerId) {
    recipients.add(user.managerId);
  }
  const ids: string[] = [];
  for (const userId of recipients) {
    const id = await createNotice(tx, {
      userId,
      type: "KPI_NO_COURSE_FOUND",
      title: "No course found",
      body: `No course was found for ${user.name} on KPI ${kpiName} (${cycleKey}).`,
      link: "/notifications",
      dedupeKey: `KPI_NO_COURSE_FOUND:${scoreId}:${userId}`,
    });
    if (id) {
      ids.push(id);
    }
  }
  return ids;
}

function snap(score: {
  id: string;
  cycleKey: string;
  achievementPct: { toString(): string };
  thresholdAtTime: number;
  status: "ON_TRACK" | "AT_RISK" | "CRITICAL";
}) {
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
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(target);
  return endOfZonedDay(parts);
}

function isUniqueConflict(error: unknown): boolean {
  return Boolean(error && typeof error === "object" && "code" in error && error.code === "P2002");
}

async function createNotice(
  tx: Prisma.TransactionClient,
  data: { userId: string; type: "ASSIGNMENT_CREATED" | "KPI_NO_COURSE_FOUND"; title: string; body: string; link: string; dedupeKey: string },
) {
  try {
    const row = await tx.notification.create({ data });
    return row.id;
  } catch (error) {
    if (!isUniqueConflict(error)) {
      throw error;
    }
    return null;
  }
}

function empty(): AutoAssignResult {
  return { created: 0, removed: 0, skipped: [], emails: [], notices: [] };
}
