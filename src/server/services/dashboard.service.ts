import type { Actor } from "@/server/auth/actor";
import { AppError } from "@/server/lib/errors";
import { prisma } from "@/server/lib/db";
import { getOverloadWarnAt, getSyncIntervalMinutes } from "@/server/lib/settings";
import {
  averageBestScore,
  completionRate,
  isActiveLearner,
  needsTraining,
  onTimeRate,
  passRate,
  statusShare,
} from "@/server/lib/dashboardRules";
import { impactDelta, overlapNote } from "@/server/lib/impactRules";
import { canViewUser } from "@/server/policies/access";
import { syncIsStale } from "@/server/services/sheetSync/runSync";

export type DashboardFilters = {
  from?: Date;
  to?: Date;
  departmentId?: string;
  managerId?: string;
};

export async function syncBanner(now = new Date()) {
  const last = await prisma.syncRun.findFirst({
    where: { status: { in: ["SUCCESS", "PARTIAL", "FAILED"] } },
    orderBy: { finishedAt: "desc" },
    select: { finishedAt: true, status: true },
  });
  const interval = await getSyncIntervalMinutes();
  return {
    lastSyncedAt: last?.finishedAt?.toISOString() ?? null,
    stale: syncIsStale(last?.finishedAt ?? null, interval, now),
    status: last?.status ?? null,
  };
}

export async function employeeDashboard(actor: Actor, userId = actor.id, now = new Date()) {
  const target = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, name: true, managerId: true, departmentId: true, status: true, department: { select: { name: true } } },
  });
  if (!target || !canViewUser(actor, target)) {
    throw new AppError("FORBIDDEN", "You cannot view this dashboard");
  }
  const [kpis, scores, assignments, impacts, banner] = await Promise.all([
    target.departmentId
      ? prisma.kpi.findMany({
          where: { departmentId: target.departmentId, status: "ACTIVE", exclusions: { none: { userId: target.id } } },
          orderBy: { name: "asc" },
        })
      : Promise.resolve([]),
    prisma.kpiScore.findMany({
      where: { userId: target.id },
      orderBy: { cycleStart: "asc" },
      select: { kpiId: true, cycleKey: true, value: true, targetAtTime: true, achievementPct: true, status: true },
    }),
    prisma.assignment.findMany({
      where: { userId: target.id, status: { notIn: ["REMOVED", "CANCELLED"] } },
      include: {
        course: { select: { id: true, title: true } },
        triggeringKpi: { select: { name: true } },
        progress: { select: { contentId: true } },
        _count: { select: { progress: true } },
      },
      orderBy: { createdAt: "desc" },
    }),
    prisma.impactRecord.findMany({
      where: { userId: target.id },
      include: { kpi: { select: { name: true } }, assignment: { include: { course: { select: { title: true } } } } },
    }),
    syncBanner(now),
  ]);
  const contentCounts = await prisma.courseContent.groupBy({
    by: ["courseId"],
    where: { active: true, courseId: { in: assignments.map((row) => row.courseId) } },
    _count: { _all: true },
  });
  const mapped = await prisma.kpiCourseMapping.findMany({
    where: { kpiId: { in: kpis.map((kpi) => kpi.id) }, course: { status: "PUBLISHED" } },
    include: { course: { select: { id: true, title: true, category: true } } },
  });
  const week = new Date(now.getTime() + 7 * 86_400_000);
  return {
    user: { id: target.id, name: target.name, department: target.department?.name ?? null },
    banner,
    kpis: kpis.map((kpi) => {
      const history = scores.filter((score) => score.kpiId === kpi.id);
      const latest = history[history.length - 1];
      return {
        id: kpi.id,
        name: kpi.name,
        target: Number(kpi.target),
        unit: kpi.unit,
        latestValue: latest ? Number(latest.value) : null,
        achievementPct: latest ? Number(latest.achievementPct) : null,
        status: latest?.status ?? null,
        sparkline: history.map((score) => Number(score.achievementPct)),
      };
    }),
    attention: assignments
      .filter((row) => row.deadline && (row.status === "ASSIGNED" || row.status === "IN_PROGRESS") && row.deadline.getTime() <= week.getTime())
      .map((row) => ({
        id: row.id,
        title: row.course.title,
        deadline: row.deadline,
        overdue: Boolean(row.deadline && row.deadline.getTime() < now.getTime()),
      })),
    training: assignments
      .filter((row) => row.status !== "COMPLETED")
      .map((row) => ({
        id: row.id,
        title: row.course.title,
        status: row.status,
        deadline: row.deadline,
        source: row.source,
        kpiName: row.triggeringKpi?.name ?? null,
        bestScorePct: row.bestScorePct == null ? null : Number(row.bestScorePct),
        progressPct: progressPct(row.progress.length, contentCounts.find((item) => item.courseId === row.courseId)?._count._all ?? 0),
      })),
    impact: impacts.map((record) => ({
      course: record.assignment.course.title,
      kpi: record.kpi.name,
      baseline: Number(record.baselineAchievementPct),
      after1: record.after1AchievementPct == null ? null : Number(record.after1AchievementPct),
      delta: impactDelta(Number(record.baselineAchievementPct), record.after1AchievementPct == null ? null : Number(record.after1AchievementPct)),
    })),
    history: assignments
      .filter((row) => row.status === "COMPLETED")
      .map((row) => ({
        id: row.id,
        title: row.course.title,
        completedAt: row.completedAt,
        bestScorePct: row.bestScorePct == null ? null : Number(row.bestScorePct),
      })),
    recommendations: mapped
      .filter((link) => {
        const latest = scores.filter((score) => score.kpiId === link.kpiId).at(-1);
        const assigned = assignments.some((row) => row.courseId === link.courseId && row.status !== "COMPLETED" && row.status !== "FAILED");
        return latest && (latest.status === "AT_RISK" || latest.status === "CRITICAL") && !assigned;
      })
      .slice(0, 5)
      .map((link) => link.course),
  };
}

export async function managerDashboard(actor: Actor, filters: DashboardFilters, now = new Date()) {
  if (actor.role === "EMPLOYEE") {
    throw new AppError("FORBIDDEN", "Managers and admins can view the team dashboard");
  }
  const managerId = actor.role === "ADMIN" ? filters.managerId : actor.id;
  const users = await prisma.user.findMany({
    where: {
      status: "ACTIVE",
      ...(managerId ? { managerId } : {}),
      ...(filters.departmentId ? { departmentId: filters.departmentId } : {}),
    },
    select: { id: true, name: true, departmentId: true },
    orderBy: { name: "asc" },
  });
  const userIds = users.map((user) => user.id);
  const departmentIds = [...new Set(users.map((user) => user.departmentId).filter((id): id is string => Boolean(id)))];
  const [kpis, scores, assignments, attempts, impacts, banner, warnAt] = await Promise.all([
    prisma.kpi.findMany({ where: { departmentId: { in: departmentIds }, status: "ACTIVE" }, orderBy: { name: "asc" } }),
    prisma.kpiScore.findMany({
      where: { userId: { in: userIds } },
      orderBy: { cycleStart: "desc" },
      select: { userId: true, kpiId: true, cycleKey: true, achievementPct: true, status: true, cycleStart: true },
    }),
    prisma.assignment.findMany({
      where: { userId: { in: userIds } },
      include: { course: { select: { title: true } }, user: { select: { name: true } } },
    }),
    prisma.assessmentAttempt.findMany({
      where: { assignment: { userId: { in: userIds } } },
      select: { status: true, passed: true },
    }),
    prisma.impactRecord.findMany({
      where: { userId: { in: userIds } },
      include: { kpi: { select: { name: true } }, assignment: { include: { course: { select: { title: true } }, user: { select: { name: true } } } } },
    }),
    syncBanner(now),
    getOverloadWarnAt(),
  ]);
  const latest = latestScores(scores);
  const mappings = await prisma.kpiCourseMapping.groupBy({
    by: ["kpiId"],
    where: { kpiId: { in: kpis.map((kpi) => kpi.id) } },
    _count: { _all: true },
  });
  const metricRows = assignments.map(toMetric);
  const period = periodOf(filters, now);
  const activeCounts = countBy(assignments.filter((row) => isActive(row.status)).map((row) => row.userId));
  return {
    banner,
    heatmap: {
      kpis: kpis.map((kpi) => ({ id: kpi.id, name: kpi.name })),
      rows: users.map((user) => ({
        user,
        cells: kpis.map((kpi) => {
          const score = latest.find((item) => item.userId === user.id && item.kpiId === kpi.id);
          return score
            ? { status: score.status, achievementPct: Number(score.achievementPct), cycleKey: score.cycleKey }
            : null;
        }),
      })),
    },
    tiles: {
      assigned: assignments.filter((row) => row.status === "ASSIGNED").length,
      inProgress: assignments.filter((row) => row.status === "IN_PROGRESS").length,
      pendingReview: assignments.filter((row) => row.status === "PENDING_REVIEW").length,
      completed: assignments.filter((row) => row.status === "COMPLETED").length,
      overdue: assignments.filter((row) => row.deadline && row.deadline < now && (row.status === "ASSIGNED" || row.status === "IN_PROGRESS")).length,
      failed: assignments.filter((row) => row.status === "FAILED").length,
    },
    actions: {
      overdue: assignments.filter((row) => row.deadline && row.deadline < now && (row.status === "ASSIGNED" || row.status === "IN_PROGRESS")).map(actionRow),
      reviews: assignments.filter((row) => row.status === "PENDING_REVIEW").map(actionRow),
      failed: assignments.filter((row) => row.status === "FAILED").map(actionRow),
      criticalNoTraining: users.flatMap((user) =>
        kpis.flatMap((kpi) => {
          const score = latest.find((item) => item.userId === user.id && item.kpiId === kpi.id);
          const mapped = mappings.find((item) => item.kpiId === kpi.id)?._count._all ?? 0;
          const since = assignments.some((row) => row.userId === user.id && row.triggeringKpiId === kpi.id && row.createdAt >= (score?.cycleStart ?? now) && row.status !== "REMOVED" && row.status !== "CANCELLED");
          return needsTraining({ latestStatus: score?.status ?? null, mappedCourseCount: mapped, hasAssignmentSinceCycle: since })
            ? [{ userId: user.id, name: user.name, kpi: kpi.name }]
            : [];
        }),
      ),
      overload: users.filter((user) => (activeCounts.get(user.id) ?? 0) > warnAt).map((user) => ({ userId: user.id, name: user.name, activeCount: activeCounts.get(user.id) ?? 0 })),
    },
    impact: impacts.map((record) => ({
      employee: record.assignment.user.name,
      kpi: record.kpi.name,
      course: record.assignment.course.title,
      baseline: Number(record.baselineAchievementPct),
      after1: record.after1AchievementPct == null ? null : Number(record.after1AchievementPct),
      after2: record.after2AchievementPct == null ? null : Number(record.after2AchievementPct),
      delta1: impactDelta(Number(record.baselineAchievementPct), record.after1AchievementPct == null ? null : Number(record.after1AchievementPct)),
      overlap: overlapNote(impacts.filter((item) => item.userId === record.userId && item.kpiId === record.kpiId).length),
    })),
    metrics: {
      completionRate: completionRate(metricRows, period.from, period.to),
      onTimeRate: onTimeRate(metricRows),
      averageBestScore: averageBestScore(metricRows, period.from, period.to),
      passRate: passRate(attempts),
    },
  };
}

export async function adminDashboard(actor: Actor, filters: DashboardFilters, now = new Date()) {
  if (actor.role !== "ADMIN") {
    throw new AppError("FORBIDDEN", "Admins can view the organisation dashboard");
  }
  const period = periodOf(filters, now);
  const users = await prisma.user.findMany({
    where: {
      status: "ACTIVE",
      ...(filters.departmentId ? { departmentId: filters.departmentId } : {}),
      ...(filters.managerId ? { managerId: filters.managerId } : {}),
    },
    select: { id: true, status: true, departmentId: true, department: { select: { name: true } } },
  });
  const userIds = users.map((user) => user.id);
  const [assignments, scores, attempts, progress, banner] = await Promise.all([
    prisma.assignment.findMany({
      where: { userId: { in: userIds } },
      include: { course: { select: { id: true, title: true } }, user: { select: { name: true, departmentId: true } } },
    }),
    prisma.kpiScore.findMany({
      where: { userId: { in: userIds } },
      orderBy: { cycleStart: "desc" },
      select: { userId: true, kpiId: true, status: true, cycleStart: true, kpi: { select: { departmentId: true, status: true } } },
    }),
    prisma.assessmentAttempt.findMany({
      where: { assignment: { userId: { in: userIds } } },
      select: { status: true, passed: true, assignment: { select: { courseId: true } } },
    }),
    prisma.contentProgress.groupBy({
      by: ["contentId"],
      _count: { _all: true },
    }),
    syncBanner(now),
  ]);
  const metricRows = assignments.map(toMetric);
  const latest = latestScores(scores.filter((score) => score.kpi.status === "ACTIVE"));
  const departments = [...new Map(users.filter((user) => user.department).map((user) => [user.departmentId, user.department?.name ?? ""])).entries()];
  const contents = await prisma.courseContent.findMany({
    where: { id: { in: progress.map((row) => row.contentId) } },
    select: { id: true, course: { select: { title: true } } },
  });
  return {
    banner,
    tiles: {
      activeUsers: users.length,
      activeLearners: users.filter((user) => isActiveLearner({
        status: user.status,
        assignments: assignments.filter((row) => row.userId === user.id),
        now,
      })).length,
      completionRate: completionRate(metricRows, period.from, period.to),
      onTimeRate: onTimeRate(metricRows),
      averageBestScore: averageBestScore(metricRows, period.from, period.to),
    },
    kpiHealth: departments.map(([departmentId, name]) => ({
      departmentId,
      name,
      ...statusShare(latest.filter((score) => score.kpi.departmentId === departmentId).map((score) => score.status)),
    })),
    overdue: assignments.filter((row) => row.deadline && row.deadline < now && (row.status === "ASSIGNED" || row.status === "IN_PROGRESS")).map(actionRow),
    failed: assignments.filter((row) => row.status === "FAILED").map(actionRow),
    courses: [...new Map(assignments.map((row) => [row.courseId, row.course.title])).entries()].map(([courseId, title]) => {
      const rows = assignments.filter((row) => row.courseId === courseId);
      return {
        courseId,
        title,
        enrollments: rows.length,
        completionRate: completionRate(rows.map(toMetric), period.from, period.to),
        averageBestScore: averageBestScore(rows.map(toMetric), period.from, period.to),
        passRate: passRate(attempts.filter((attempt) => attempt.assignment.courseId === courseId)),
      };
    }),
    library: {
      views: progress.reduce((sum, row) => sum + row._count._all, 0),
      selfEnrolled: assignments.filter((row) => row.source === "SELF").length,
      assigned: assignments.filter((row) => row.source !== "SELF").length,
      top: contents.slice(0, 5).map((content) => ({
        title: content.course.title,
        views: progress.find((row) => row.contentId === content.id)?._count._all ?? 0,
      })),
    },
  };
}

function periodOf(filters: DashboardFilters, now: Date) {
  return {
    from: filters.from ?? new Date(now.getTime() - 90 * 86_400_000),
    to: filters.to ?? now,
  };
}

function latestScores<T extends { userId: string; kpiId: string; cycleStart: Date }>(scores: T[]): T[] {
  const seen = new Set<string>();
  const latest: T[] = [];
  for (const score of scores) {
    const key = `${score.userId}:${score.kpiId}`;
    if (!seen.has(key)) {
      seen.add(key);
      latest.push(score);
    }
  }
  return latest;
}

function toMetric(row: { status: string; createdAt: Date; completedAt: Date | null; deadline: Date | null; bestScorePct: { toString(): string } | null }) {
  return {
    status: row.status,
    createdAt: row.createdAt,
    completedAt: row.completedAt,
    deadline: row.deadline,
    bestScorePct: row.bestScorePct == null ? null : Number(row.bestScorePct),
  };
}

function actionRow(row: { id: string; course: { title: string }; user: { name: string }; deadline: Date | null; status: string }) {
  return { id: row.id, course: row.course.title, employee: row.user.name, deadline: row.deadline, status: row.status };
}

function isActive(status: string) {
  return status === "ASSIGNED" || status === "IN_PROGRESS" || status === "PENDING_REVIEW";
}

function countBy(ids: string[]) {
  const counts = new Map<string, number>();
  for (const id of ids) {
    counts.set(id, (counts.get(id) ?? 0) + 1);
  }
  return counts;
}

function progressPct(viewed: number, total: number) {
  return total === 0 ? 0 : Math.round((viewed / total) * 100);
}
