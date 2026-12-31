import type { Prisma } from "@prisma/client";

import type { Actor } from "@/server/auth/actor";
import { AppError } from "@/server/lib/errors";
import { prisma } from "@/server/lib/db";
import { resolvedScoreReason } from "@/server/lib/scoreReasons";
import { canViewUser } from "@/server/policies/access";
import { correctionReasonsForScores } from "@/server/services/scoreReason.service";

export async function listScores(
  actor: Actor,
  filters: {
    userId?: string;
    kpiId?: string;
    cycleKey?: string;
    departmentId?: string;
  },
) {
  const where = await scoreWhere(actor, filters);
  const scores = await prisma.kpiScore.findMany({
    where,
    include: {
      kpi: { select: { id: true, name: true, unit: true } },
      user: { select: { id: true, name: true, managerId: true } },
    },
    orderBy: { cycleStart: "desc" },
  });
  return scores.map(toScore);
}

export async function scoreHistory(actor: Actor, userId: string, kpiId: string) {
  await assertCanReadUser(actor, userId);
  const scores = await prisma.kpiScore.findMany({
    where: { userId, kpiId },
    orderBy: { cycleStart: "asc" },
  });
  const correctionReasons = await correctionReasonsForScores(scores.map((score) => score.id));
  return scores.map((score) => ({
    cycleKey: score.cycleKey,
    value: Number(score.value),
    target: Number(score.targetAtTime),
    thresholdPct: score.thresholdAtTime,
    achievementPct: Number(score.achievementPct),
    status: score.status,
    reason: resolvedScoreReason(score.note, correctionReasons.get(score.id)),
  }));
}

export async function kpiTeamResults(actor: Actor, kpiId: string) {
  if (actor.role === "EMPLOYEE") {
    throw new AppError("FORBIDDEN", "Managers and admins can view team results");
  }
  const kpi = await prisma.kpi.findUnique({
    where: { id: kpiId },
    select: { id: true, departmentId: true },
  });
  if (!kpi) {
    throw new AppError("NOT_FOUND", "KPI not found");
  }
  if (actor.role === "MANAGER" && kpi.departmentId !== actor.departmentId) {
    throw new AppError("FORBIDDEN", "You cannot view this KPI");
  }
  const [users, excluded] = await Promise.all([
    prisma.user.findMany({
      where: {
        departmentId: kpi.departmentId,
        status: "ACTIVE",
        ...(actor.role === "MANAGER" ? { OR: [{ id: actor.id }, { managerId: actor.id }] } : {}),
      },
      select: { id: true, name: true, email: true },
      orderBy: { name: "asc" },
    }),
    prisma.kpiAssignment.findMany({ where: { kpiId, status: "ACTIVE" }, select: { userId: true } }),
  ]);
  const assigned = new Set(excluded.map((row) => row.userId));
  const visible = users.filter((user) => assigned.has(user.id));
  const scores = await prisma.kpiScore.findMany({
    where: { kpiId, userId: { in: visible.map((user) => user.id) } },
    orderBy: { cycleStart: "desc" },
  });
  return visible.map((user) => {
    const history = scores.filter((score) => score.userId === user.id);
    const latest = history[0];
    return {
      user,
      latest: latest
        ? {
            cycleKey: latest.cycleKey,
            value: Number(latest.value),
            achievementPct: Number(latest.achievementPct),
            status: latest.status,
          }
        : null,
    };
  });
}

export async function scoreGrid(actor: Actor, cycleKey: string, departmentId?: string) {
  if (actor.role === "EMPLOYEE") {
    throw new AppError("FORBIDDEN", "Managers and admins can view the team grid");
  }
  const users = await prisma.user.findMany({
    where: {
      status: "ACTIVE",
      ...(actor.role === "MANAGER" ? { OR: [{ id: actor.id }, { managerId: actor.id }] } : {}),
      departmentId: actor.role === "ADMIN" ? departmentId : actor.departmentId ?? undefined,
    },
    select: { id: true, name: true },
    orderBy: { name: "asc" },
  });
  const scores = await prisma.kpiScore.findMany({
    where: { cycleKey, userId: { in: users.map((user) => user.id) } },
    include: { kpi: { select: { id: true, name: true } } },
  });
  return {
    cycleKey,
    rows: users.map((user) => ({
      user,
      cells: scores
        .filter((score) => score.userId === user.id)
        .map((score) => ({
          kpiId: score.kpi.id,
          kpiName: score.kpi.name,
          achievementPct: Number(score.achievementPct),
          status: score.status,
        })),
    })),
  };
}

async function scoreWhere(
  actor: Actor,
  filters: { userId?: string; kpiId?: string; cycleKey?: string; departmentId?: string },
): Promise<Prisma.KpiScoreWhereInput> {
  if (filters.userId) {
    await assertCanReadUser(actor, filters.userId);
  }
  if (actor.role === "EMPLOYEE") {
    if (filters.userId && filters.userId !== actor.id) {
      throw new AppError("FORBIDDEN", "You cannot view these scores");
    }
    return { ...filters, userId: actor.id };
  }
  if (actor.role === "MANAGER") {
    const team = await prisma.user.findMany({
      where: { OR: [{ id: actor.id }, { managerId: actor.id }] },
      select: { id: true },
    });
    return {
      ...filters,
      userId: filters.userId ?? { in: team.map((user) => user.id) },
    };
  }
  return filters;
}

async function assertCanReadUser(actor: Actor, userId: string) {
  const target = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, managerId: true },
  });
  if (!target || !canViewUser(actor, target)) {
    throw new AppError("FORBIDDEN", "You cannot view these scores");
  }
}

function toScore(score: {
  id: string;
  cycleKey: string;
  value: { toString(): string };
  targetAtTime: { toString(): string };
  thresholdAtTime: number;
  achievementPct: { toString(): string };
  status: "ON_TRACK" | "AT_RISK" | "CRITICAL";
  note: string | null;
  kpi: { id: string; name: string; unit: string };
  user: { id: string; name: string };
}) {
  return {
    id: score.id,
    cycleKey: score.cycleKey,
    value: Number(score.value),
    target: Number(score.targetAtTime),
    thresholdPct: score.thresholdAtTime,
    achievementPct: Number(score.achievementPct),
    status: score.status,
    note: score.note,
    kpi: score.kpi,
    user: score.user,
  };
}
