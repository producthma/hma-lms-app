import { Prisma } from "@prisma/client";

import type { PersonKpiAssignInput } from "@/schemas/personKpis";
import type { Actor } from "@/server/auth/actor";
import { prisma } from "@/server/lib/db";
import { AppError } from "@/server/lib/errors";
import { assertTarget } from "@/server/lib/kpiRules";
import {
  assertCanEditPersonKpis,
  canEditPersonKpis,
  canViewPersonKpis,
  metPersonalTarget,
} from "@/server/lib/personKpiRules";
import { resolvedScoreReason } from "@/server/lib/scoreReasons";
import { writeAudit } from "@/server/services/audit.service";
import { correctionReasonsForScores } from "@/server/services/scoreReason.service";

export async function getPersonKpiBoard(actor: Actor, userId: string) {
  const person = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, name: true, role: true, managerId: true, departmentId: true, status: true },
  });
  if (!person) {
    throw new AppError("NOT_FOUND", "Person not found");
  }
  if (!canViewPersonKpis(actor, person)) {
    throw new AppError("FORBIDDEN", "You cannot view this person's KPIs");
  }
  const canEdit =
    actor.role === "ADMIN" ||
    (actor.role === "MANAGER" && person.managerId === actor.id && person.id !== actor.id);

  const [assignments, scores, departmentKpis] = await Promise.all([
    prisma.kpiAssignment.findMany({
      where: { userId: person.id },
      include: {
        kpi: {
          select: {
            id: true,
            name: true,
            unit: true,
            frequency: true,
            direction: true,
            status: true,
            thresholdPct: true,
            departmentId: true,
          },
        },
      },
      orderBy: { kpi: { name: "asc" } },
    }),
    prisma.kpiScore.findMany({
      where: { userId: person.id },
      orderBy: { cycleStart: "asc" },
    }),
    person.departmentId
      ? prisma.kpi.findMany({
          where: { departmentId: person.departmentId, status: "ACTIVE" },
          orderBy: { name: "asc" },
          select: { id: true, name: true, unit: true, target: true, frequency: true },
        })
      : Promise.resolve([]),
  ]);

  const active = assignments.filter((row) => row.status === "ACTIVE" && row.kpi.status === "ACTIVE");
  const assignedIds = new Set(active.map((row) => row.kpiId));
  const correctionReasons = await correctionReasonsForScores(scores.map((score) => score.id));
  return {
    person: { id: person.id, name: person.name, departmentId: person.departmentId },
    canEdit,
    availableKpis: departmentKpis
      .filter((kpi) => !assignedIds.has(kpi.id))
      .map((kpi) => ({ ...kpi, target: Number(kpi.target) })),
    kpis: active.map((row) => {
      const history = scores.filter((score) => score.kpiId === row.kpiId);
      return {
        assignmentId: row.id,
        kpiId: row.kpi.id,
        name: row.kpi.name,
        unit: row.kpi.unit,
        frequency: row.kpi.frequency,
        direction: row.kpi.direction,
        personalTarget: Number(row.personalTarget),
        thresholdPct: row.kpi.thresholdPct,
        months: history.map((score) => ({
          id: score.cycleKey,
          cycleKey: score.cycleKey,
          value: Number(score.value),
          personalTarget: Number(score.targetAtTime),
          achievementPct: Number(score.achievementPct),
          status: score.status,
          met: metPersonalTarget(Number(score.achievementPct)),
          reason: resolvedScoreReason(score.note, correctionReasons.get(score.id)),
        })),
      };
    }),
  };
}

export async function assignPersonKpi(actor: Actor, userId: string, input: PersonKpiAssignInput) {
  const person = await loadPerson(userId);
  assertCanEditPersonKpis(actor, person);
  const kpi = await prisma.kpi.findUnique({
    where: { id: input.kpiId },
    select: { id: true, departmentId: true, status: true, target: true, name: true },
  });
  if (!kpi || kpi.status !== "ACTIVE") {
    throw new AppError("BUSINESS_RULE", "Choose an active KPI");
  }
  if (kpi.departmentId !== person.departmentId) {
    throw new AppError("BUSINESS_RULE", "Only KPIs from the person's own department can be assigned");
  }
  const personalTarget = assertTarget(input.personalTarget ?? Number(kpi.target));
  return prisma.$transaction(async (tx) => {
    const existing = await tx.kpiAssignment.findUnique({
      where: { kpiId_userId: { kpiId: kpi.id, userId: person.id } },
    });
    const saved = existing
      ? await tx.kpiAssignment.update({
          where: { id: existing.id },
          data: {
            status: "ACTIVE",
            endedAt: null,
            personalTarget: new Prisma.Decimal(personalTarget),
            assignedById: actor.id,
          },
        })
      : await tx.kpiAssignment.create({
          data: {
            kpiId: kpi.id,
            userId: person.id,
            personalTarget: new Prisma.Decimal(personalTarget),
            assignedById: actor.id,
          },
        });
    await writeAudit(tx, {
      actorId: actor.id,
      action: existing ? "KPI_PERSON_REASSIGNED" : "KPI_PERSON_ASSIGNED",
      entityType: "KpiAssignment",
      entityId: saved.id,
      before: existing ? { status: existing.status, personalTarget: Number(existing.personalTarget) } : null,
      after: { userId: person.id, kpiId: kpi.id, personalTarget, status: "ACTIVE" },
    });
    return { id: saved.id, kpiId: kpi.id, personalTarget };
  });
}

export async function updatePersonKpiTarget(actor: Actor, userId: string, kpiId: string, personalTarget: number) {
  const person = await loadPerson(userId);
  assertCanEditPersonKpis(actor, person);
  const target = assertTarget(personalTarget);
  return prisma.$transaction(async (tx) => {
    const existing = await tx.kpiAssignment.findUnique({
      where: { kpiId_userId: { kpiId, userId: person.id } },
    });
    if (!existing || existing.status !== "ACTIVE") {
      throw new AppError("NOT_FOUND", "This person does not have that KPI");
    }
    const saved = await tx.kpiAssignment.update({
      where: { id: existing.id },
      data: { personalTarget: new Prisma.Decimal(target) },
    });
    await writeAudit(tx, {
      actorId: actor.id,
      action: "KPI_PERSON_TARGET_UPDATED",
      entityType: "KpiAssignment",
      entityId: saved.id,
      before: { personalTarget: Number(existing.personalTarget) },
      after: { personalTarget: target },
    });
    return { id: saved.id, personalTarget: target };
  });
}

export async function bulkUpdateKpiPersonalTargets(actor: Actor, kpiId: string, personalTarget: number) {
  if (actor.role === "EMPLOYEE") {
    throw new AppError("FORBIDDEN", "You can set KPIs only for people on your team");
  }
  const kpi = await prisma.kpi.findUnique({
    where: { id: kpiId },
    select: { id: true, departmentId: true },
  });
  if (!kpi) {
    throw new AppError("NOT_FOUND", "KPI not found");
  }
  if (actor.role !== "ADMIN" && kpi.departmentId !== actor.departmentId) {
    throw new AppError("FORBIDDEN", "You cannot view this KPI");
  }
  const target = assertTarget(personalTarget);
  const assignments = await prisma.kpiAssignment.findMany({
    where: { kpiId: kpi.id, status: "ACTIVE" },
    include: {
      user: { select: { id: true, managerId: true, role: true, departmentId: true, status: true } },
    },
  });
  const changing = assignments.filter(
    (row) =>
      row.user.status === "ACTIVE" &&
      canEditPersonKpis(actor, row.user) &&
      Number(row.personalTarget) !== target,
  );
  if (changing.length === 0) {
    return { changed: 0, personalTarget: target };
  }
  await prisma.$transaction(async (tx) => {
    await tx.kpiAssignment.updateMany({
      where: { id: { in: changing.map((row) => row.id) } },
      data: { personalTarget: new Prisma.Decimal(target) },
    });
    await tx.auditLog.createMany({
      data: changing.map((row) => ({
        actorId: actor.id,
        action: "KPI_PERSON_TARGET_UPDATED",
        entityType: "KpiAssignment",
        entityId: row.id,
        before: { personalTarget: Number(row.personalTarget) },
        after: { personalTarget: target },
      })),
    });
  });
  return { changed: changing.length, personalTarget: target };
}

export async function endPersonKpi(actor: Actor, userId: string, kpiId: string) {
  const person = await loadPerson(userId);
  assertCanEditPersonKpis(actor, person);
  return prisma.$transaction(async (tx) => {
    const existing = await tx.kpiAssignment.findUnique({
      where: { kpiId_userId: { kpiId, userId: person.id } },
    });
    if (!existing || existing.status !== "ACTIVE") {
      throw new AppError("NOT_FOUND", "This person does not have that KPI");
    }
    const saved = await tx.kpiAssignment.update({
      where: { id: existing.id },
      data: { status: "ENDED", endedAt: new Date() },
    });
    await writeAudit(tx, {
      actorId: actor.id,
      action: "KPI_PERSON_ENDED",
      entityType: "KpiAssignment",
      entityId: saved.id,
      before: { status: "ACTIVE", personalTarget: Number(existing.personalTarget) },
      after: { status: "ENDED" },
    });
    return { id: saved.id, status: saved.status };
  });
}

async function loadPerson(userId: string) {
  const person = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, role: true, managerId: true, departmentId: true, status: true },
  });
  if (!person || person.status !== "ACTIVE") {
    throw new AppError("NOT_FOUND", "Person not found");
  }
  return person;
}
