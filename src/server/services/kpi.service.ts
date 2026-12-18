import type { Actor } from "@/server/auth/actor";
import { AppError } from "@/server/lib/errors";
import { prisma } from "@/server/lib/db";

export async function listKpis(
  actor: Actor,
  filters: { departmentId?: string; status?: "ACTIVE" | "ARCHIVED" },
) {
  const departmentId = actor.role === "ADMIN" ? filters.departmentId : actor.departmentId ?? undefined;
  if (actor.role !== "ADMIN" && !departmentId) {
    return [];
  }
  const kpis = await prisma.kpi.findMany({
    where: {
      departmentId,
      status: filters.status,
      ...(actor.role === "EMPLOYEE"
        ? { exclusions: { none: { userId: actor.id } } }
        : {}),
    },
    include: {
      department: { select: { id: true, name: true } },
      _count: { select: { courses: true } },
    },
    orderBy: { name: "asc" },
  });
  return kpis.map((kpi) => ({
    id: kpi.id,
    name: kpi.name,
    unit: kpi.unit,
    direction: kpi.direction,
    frequency: kpi.frequency,
    target: Number(kpi.target),
    thresholdPct: kpi.thresholdPct,
    status: kpi.status,
    department: kpi.department,
    linkedCourseCount: kpi._count.courses,
  }));
}

export async function getKpi(actor: Actor, id: string) {
  const kpi = await prisma.kpi.findUnique({
    where: { id },
    include: {
      department: { select: { id: true, name: true } },
      courses: { include: { course: { select: { id: true, title: true, courseCode: true, status: true } } } },
      exclusions: { select: { userId: true, reason: true } },
    },
  });
  if (!kpi) {
    throw new AppError("NOT_FOUND", "KPI not found");
  }
  if (actor.role !== "ADMIN" && kpi.departmentId !== actor.departmentId) {
    throw new AppError("FORBIDDEN", "You cannot view this KPI");
  }
  if (actor.role === "EMPLOYEE" && kpi.exclusions.some((exclusion) => exclusion.userId === actor.id)) {
    throw new AppError("NOT_FOUND", "KPI not found");
  }
  const excludedUsers =
    actor.role === "EMPLOYEE"
      ? []
      : await prisma.user.findMany({
          where: { id: { in: kpi.exclusions.map((exclusion) => exclusion.userId) } },
          select: { id: true, name: true, email: true },
        });
  return {
    id: kpi.id,
    name: kpi.name,
    description: kpi.description,
    unit: kpi.unit,
    direction: kpi.direction,
    frequency: kpi.frequency,
    target: Number(kpi.target),
    thresholdPct: kpi.thresholdPct,
    status: kpi.status,
    consecutiveCycles: kpi.ruleConsecutiveCycles,
    deadlineDays: kpi.ruleDeadlineDays,
    mandatory: kpi.ruleMandatory,
    department: kpi.department,
    courses: kpi.courses.map((link) => link.course),
    exclusions: excludedUsers,
  };
}
