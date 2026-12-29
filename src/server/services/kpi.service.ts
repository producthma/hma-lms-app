import { Prisma } from "@prisma/client";

import type {
  CreateKpiInput,
  KpiCourseLinkInput,
  KpiExclusionInput,
  UpdateKpiInput,
} from "@/schemas/kpis";
import type { Actor } from "@/server/auth/actor";
import { prisma } from "@/server/lib/db";
import { AppError } from "@/server/lib/errors";
import {
  assertCanEditCourseLinks,
  assertCanEditKpis,
  assertDirectionUnlocked,
  assertFrequencyUnlocked,
  assertKpiName,
  assertKpiUnit,
  assertPositiveInt,
  assertTarget,
  assertThreshold,
  assertUniqueKpiName,
  kpiDepartmentForCreate,
} from "@/server/lib/kpiRules";
import { writeAudit } from "@/server/services/audit.service";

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
      _count: { select: { scores: true } },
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
    weight: kpi.weight == null ? null : Number(kpi.weight),
    scoreCount: kpi._count.scores,
    department: kpi.department,
    courses: kpi.courses.map((link) => link.course),
    exclusions: excludedUsers.map((user) => ({
      ...user,
      reason: kpi.exclusions.find((exclusion) => exclusion.userId === user.id)?.reason ?? null,
    })),
  };
}

export async function listKpiEditOptions(actor: Actor, departmentId?: string) {
  if (actor.role === "EMPLOYEE") {
    throw new AppError("FORBIDDEN", "You cannot edit KPIs");
  }
  const scopedDepartmentId =
    actor.role === "ADMIN" ? departmentId : actor.departmentId ?? undefined;
  if (actor.role === "MANAGER" && !scopedDepartmentId) {
    throw new AppError("FORBIDDEN", "You can edit KPIs only for your own department");
  }
  const [departments, courses, people] = await Promise.all([
    prisma.department.findMany({
      where: {
        status: "ACTIVE",
        ...(actor.role === "MANAGER" ? { id: actor.departmentId ?? "" } : {}),
      },
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    }),
    actor.role === "ADMIN"
      ? prisma.course.findMany({
          orderBy: { title: "asc" },
          select: { id: true, title: true, courseCode: true, status: true },
        })
      : Promise.resolve([]),
    scopedDepartmentId
      ? prisma.user.findMany({
          where: {
            departmentId: scopedDepartmentId,
            status: "ACTIVE",
            role: { in: ["EMPLOYEE", "MANAGER"] },
          },
          orderBy: { name: "asc" },
          select: { id: true, name: true, email: true },
        })
      : Promise.resolve([]),
  ]);
  return { departments, courses, people };
}

export async function createKpi(actor: Actor, input: CreateKpiInput) {
  const departmentId = kpiDepartmentForCreate(actor, input.departmentId);
  assertCanEditKpis(actor, departmentId);
  const name = assertKpiName(input.name);
  const unit = assertKpiUnit(input.unit);
  const target = assertTarget(input.target);
  const thresholdPct = assertThreshold(input.thresholdPct);
  const consecutiveCycles = assertPositiveInt(input.consecutiveCycles ?? 1, "Consecutive cycles");
  const deadlineDays = assertPositiveInt(input.deadlineDays ?? 30, "Deadline days");

  return prisma.$transaction(async (tx) => {
    const department = await tx.department.findUnique({
      where: { id: departmentId },
      select: { id: true, status: true },
    });
    if (!department || department.status !== "ACTIVE") {
      throw new AppError("BUSINESS_RULE", "Choose an active department");
    }
    const existing = await tx.kpi.findMany({
      where: { departmentId },
      select: { id: true, name: true },
    });
    assertUniqueKpiName(name, existing);
    const saved = await tx.kpi.create({
      data: {
        departmentId,
        name,
        description: blankToNull(input.description),
        unit,
        direction: input.direction,
        target: new Prisma.Decimal(target),
        thresholdPct,
        frequency: input.frequency,
        ruleConsecutiveCycles: consecutiveCycles,
        ruleDeadlineDays: deadlineDays,
        ruleMandatory: input.mandatory ?? true,
        weight: input.weight == null ? null : new Prisma.Decimal(input.weight),
        status: "ACTIVE",
      },
    });
    await writeAudit(tx, {
      actorId: actor.id,
      action: "KPI_CREATED",
      entityType: "Kpi",
      entityId: saved.id,
      after: { name: saved.name, departmentId, target, status: saved.status },
    });
    return toKpiWriteDto(saved);
  });
}

export async function updateKpi(actor: Actor, id: string, input: UpdateKpiInput) {
  return prisma.$transaction(async (tx) => {
    const existing = await tx.kpi.findUnique({
      where: { id },
      include: { _count: { select: { scores: true } } },
    });
    if (!existing) {
      throw new AppError("NOT_FOUND", "KPI not found");
    }
    assertCanEditKpis(actor, existing.departmentId);

    const nextName = input.name === undefined ? existing.name : assertKpiName(input.name);
    const siblings = await tx.kpi.findMany({
      where: { departmentId: existing.departmentId },
      select: { id: true, name: true },
    });
    assertUniqueKpiName(nextName, siblings, existing.id);
    assertDirectionUnlocked({
      scoreCount: existing._count.scores,
      current: existing.direction,
      next: input.direction,
    });
    assertFrequencyUnlocked({
      scoreCount: existing._count.scores,
      current: existing.frequency,
      next: input.frequency,
    });

    const nextStatus = input.status ?? existing.status;
    const saved = await tx.kpi.update({
      where: { id: existing.id },
      data: {
        name: nextName,
        description:
          input.description === undefined ? existing.description : blankToNull(input.description),
        unit: input.unit === undefined ? existing.unit : assertKpiUnit(input.unit),
        direction: input.direction ?? existing.direction,
        target:
          input.target === undefined
            ? existing.target
            : new Prisma.Decimal(assertTarget(input.target)),
        thresholdPct:
          input.thresholdPct === undefined
            ? existing.thresholdPct
            : assertThreshold(input.thresholdPct),
        frequency: input.frequency ?? existing.frequency,
        ruleConsecutiveCycles:
          input.consecutiveCycles === undefined
            ? existing.ruleConsecutiveCycles
            : assertPositiveInt(input.consecutiveCycles, "Consecutive cycles"),
        ruleDeadlineDays:
          input.deadlineDays === undefined
            ? existing.ruleDeadlineDays
            : assertPositiveInt(input.deadlineDays, "Deadline days"),
        ruleMandatory: input.mandatory ?? existing.ruleMandatory,
        weight:
          input.weight === undefined
            ? existing.weight
            : input.weight == null
              ? null
              : new Prisma.Decimal(input.weight),
        status: nextStatus,
        archivedAt:
          nextStatus === "ARCHIVED"
            ? existing.archivedAt ?? new Date()
            : nextStatus === "ACTIVE"
              ? null
              : existing.archivedAt,
      },
    });

    if (existing.status !== saved.status) {
      await writeAudit(tx, {
        actorId: actor.id,
        action: saved.status === "ARCHIVED" ? "KPI_ARCHIVED" : "KPI_RESTORED",
        entityType: "Kpi",
        entityId: saved.id,
        before: { status: existing.status },
        after: { status: saved.status },
      });
    } else {
      await writeAudit(tx, {
        actorId: actor.id,
        action: "KPI_UPDATED",
        entityType: "Kpi",
        entityId: saved.id,
        before: {
          name: existing.name,
          target: Number(existing.target),
          thresholdPct: existing.thresholdPct,
        },
        after: {
          name: saved.name,
          target: Number(saved.target),
          thresholdPct: saved.thresholdPct,
        },
      });
    }
    return toKpiWriteDto(saved);
  });
}

export async function linkKpiCourse(actor: Actor, kpiId: string, input: KpiCourseLinkInput) {
  assertCanEditCourseLinks(actor);
  return prisma.$transaction(async (tx) => {
    const kpi = await tx.kpi.findUnique({ where: { id: kpiId }, select: { id: true, status: true } });
    if (!kpi) {
      throw new AppError("NOT_FOUND", "KPI not found");
    }
    if (kpi.status !== "ACTIVE") {
      throw new AppError("BUSINESS_RULE", "Restore the KPI before changing course links");
    }
    const course = await tx.course.findUnique({
      where: { id: input.courseId },
      select: { id: true, courseCode: true },
    });
    if (!course) {
      throw new AppError("NOT_FOUND", "Course not found");
    }
    const existing = await tx.kpiCourseMapping.findUnique({
      where: { kpiId_courseId: { kpiId, courseId: course.id } },
    });
    if (existing) {
      throw new AppError("CONFLICT", "That course is already linked to this KPI");
    }
    await tx.kpiCourseMapping.create({ data: { kpiId, courseId: course.id } });
    await writeAudit(tx, {
      actorId: actor.id,
      action: "KPI_COURSE_LINKED",
      entityType: "Kpi",
      entityId: kpiId,
      after: { courseId: course.id, courseCode: course.courseCode },
    });
    return { kpiId, courseId: course.id };
  });
}

export async function unlinkKpiCourse(actor: Actor, kpiId: string, courseId: string) {
  assertCanEditCourseLinks(actor);
  return prisma.$transaction(async (tx) => {
    const kpi = await tx.kpi.findUnique({ where: { id: kpiId }, select: { status: true } });
    if (!kpi) {
      throw new AppError("NOT_FOUND", "KPI not found");
    }
    if (kpi.status !== "ACTIVE") {
      throw new AppError("BUSINESS_RULE", "Restore the KPI before changing course links");
    }
    const link = await tx.kpiCourseMapping.findUnique({
      where: { kpiId_courseId: { kpiId, courseId } },
    });
    if (!link) {
      throw new AppError("NOT_FOUND", "Course link not found");
    }
    await tx.kpiCourseMapping.delete({ where: { id: link.id } });
    await writeAudit(tx, {
      actorId: actor.id,
      action: "KPI_COURSE_UNLINKED",
      entityType: "Kpi",
      entityId: kpiId,
      before: { courseId },
    });
    return { kpiId, courseId };
  });
}

export async function excludeFromKpi(actor: Actor, kpiId: string, input: KpiExclusionInput) {
  return prisma.$transaction(async (tx) => {
    const kpi = await tx.kpi.findUnique({
      where: { id: kpiId },
      select: { id: true, departmentId: true, status: true },
    });
    if (!kpi) {
      throw new AppError("NOT_FOUND", "KPI not found");
    }
    assertCanEditKpis(actor, kpi.departmentId);
    if (kpi.status !== "ACTIVE") {
      throw new AppError("BUSINESS_RULE", "Restore the KPI before changing exclusions");
    }
    const user = await tx.user.findUnique({
      where: { id: input.userId },
      select: { id: true, departmentId: true, role: true, status: true },
    });
    if (!user || user.departmentId !== kpi.departmentId || user.role === "ADMIN") {
      throw new AppError("BUSINESS_RULE", "Exclude someone from this KPI's department");
    }
    const saved = await tx.kpiExclusion.upsert({
      where: { kpiId_userId: { kpiId, userId: user.id } },
      update: { reason: blankToNull(input.reason) },
      create: { kpiId, userId: user.id, reason: blankToNull(input.reason) },
    });
    await writeAudit(tx, {
      actorId: actor.id,
      action: "KPI_EXCLUSION_ADDED",
      entityType: "Kpi",
      entityId: kpiId,
      after: { userId: user.id, reason: saved.reason },
    });
    return { kpiId, userId: user.id, reason: saved.reason };
  });
}

export async function removeKpiExclusion(actor: Actor, kpiId: string, userId: string) {
  return prisma.$transaction(async (tx) => {
    const kpi = await tx.kpi.findUnique({
      where: { id: kpiId },
      select: { id: true, departmentId: true, status: true },
    });
    if (!kpi) {
      throw new AppError("NOT_FOUND", "KPI not found");
    }
    assertCanEditKpis(actor, kpi.departmentId);
    if (kpi.status !== "ACTIVE") {
      throw new AppError("BUSINESS_RULE", "Restore the KPI before changing exclusions");
    }
    const existing = await tx.kpiExclusion.findUnique({
      where: { kpiId_userId: { kpiId, userId } },
    });
    if (!existing) {
      throw new AppError("NOT_FOUND", "Exclusion not found");
    }
    await tx.kpiExclusion.delete({ where: { id: existing.id } });
    await writeAudit(tx, {
      actorId: actor.id,
      action: "KPI_EXCLUSION_REMOVED",
      entityType: "Kpi",
      entityId: kpiId,
      before: { userId },
    });
    return { kpiId, userId };
  });
}

function blankToNull(value: string | null | undefined): string | null {
  if (value === undefined || value === null) {
    return null;
  }
  const trimmed = value.trim();
  return trimmed === "" ? null : trimmed;
}

function toKpiWriteDto(kpi: {
  id: string;
  departmentId: string;
  name: string;
  status: "ACTIVE" | "ARCHIVED";
  target: Prisma.Decimal;
  thresholdPct: number;
}) {
  return {
    id: kpi.id,
    departmentId: kpi.departmentId,
    name: kpi.name,
    status: kpi.status,
    target: Number(kpi.target),
    thresholdPct: kpi.thresholdPct,
  };
}
