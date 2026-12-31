import { Prisma } from "@prisma/client";

import type { ResultEntryInput, ResultGridInput, ScoreReasonInput } from "@/schemas/results";
import type { Actor } from "@/server/auth/actor";
import { getCycleBounds, getCycleKey, previousCycleKey } from "@/server/lib/cycles";
import { prisma } from "@/server/lib/db";
import { AppError } from "@/server/lib/errors";
import {
  assertCanEnterResults,
  assertEndedCycle,
  assertRawValue,
  assertResultInScope,
} from "@/server/lib/resultRules";
import { resolvedScoreReason, savedReason } from "@/server/lib/scoreReasons";
import { scoreResult } from "@/server/lib/scoring";
import { getTimezone } from "@/server/lib/settings";
import { writeAudit } from "@/server/services/audit.service";
import { correctionReasonsForScores } from "@/server/services/scoreReason.service";
import { runAutoAssign } from "@/server/services/autoAssign.service";
import { recomputeImpact } from "@/server/services/impact.service";
import { deliverEmail, notify } from "@/server/services/notification.service";

export async function listResultDepartments(actor: Actor) {
  assertCanEnterResults(actor);
  if (actor.role === "MANAGER") {
    if (!actor.departmentId) {
      return [];
    }
    const department = await prisma.department.findUnique({
      where: { id: actor.departmentId },
      select: { id: true, name: true },
    });
    return department ? [department] : [];
  }
  return prisma.department.findMany({
    where: { status: "ACTIVE" },
    orderBy: { name: "asc" },
    select: { id: true, name: true },
  });
}

export async function getResultGrid(actor: Actor, input: { departmentId?: string; cycleKey?: string }) {
  assertCanEnterResults(actor);
  const timeZone = await getTimezone();
  const departmentId = actor.role === "ADMIN" ? input.departmentId : actor.departmentId ?? undefined;
  if (!departmentId) {
    throw new AppError("VALIDATION_ERROR", "Choose a department");
  }
  if (actor.role === "MANAGER" && departmentId !== actor.departmentId) {
    throw new AppError("FORBIDDEN", "You can enter results only for your own team");
  }
  const cycleKey = input.cycleKey?.trim() || previousCycleKey(getCycleKey(new Date(), "MONTHLY", timeZone));
  const [people, kpis] = await Promise.all([
    prisma.user.findMany({
      where: {
        status: "ACTIVE",
        departmentId,
        role: { in: ["EMPLOYEE", "MANAGER"] },
        ...(actor.role === "MANAGER" ? { managerId: actor.id } : {}),
      },
      orderBy: { name: "asc" },
      select: { id: true, name: true, email: true },
    }),
    prisma.kpi.findMany({
      where: { departmentId, status: "ACTIVE" },
      orderBy: { name: "asc" },
      select: { id: true, name: true, unit: true, frequency: true, target: true },
    }),
  ]);
  const userIds = people.map((person) => person.id);
  const kpiIds = kpis.map((kpi) => kpi.id);
  const [scores, drafts, assignments] = await Promise.all([
    prisma.kpiScore.findMany({
      where: { cycleKey, userId: { in: userIds }, kpiId: { in: kpiIds } },
    }),
    prisma.kpiResultDraft.findMany({
      where: { cycleKey, userId: { in: userIds }, kpiId: { in: kpiIds } },
    }),
    prisma.kpiAssignment.findMany({
      where: { kpiId: { in: kpiIds }, userId: { in: userIds }, status: "ACTIVE" },
      select: { kpiId: true, userId: true, personalTarget: true },
    }),
  ]);
  const assigned = new Map(assignments.map((row) => [`${row.kpiId}:${row.userId}`, Number(row.personalTarget)]));
  const correctionReasons = await correctionReasonsForScores(scores.map((score) => score.id));
  return {
    departmentId,
    cycleKey,
    kpis: kpis.map((kpi) => ({ ...kpi, target: Number(kpi.target) })),
    rows: people.map((person) => ({
      user: person,
      cells: kpis.map((kpi) => {
        const score = scores.find((row) => row.userId === person.id && row.kpiId === kpi.id);
        const draft = drafts.find((row) => row.userId === person.id && row.kpiId === kpi.id);
        return {
          kpiId: kpi.id,
          excluded: !assigned.has(`${kpi.id}:${person.id}`),
          confirmed: score
            ? {
                id: score.id,
                value: Number(score.value),
                achievementPct: Number(score.achievementPct),
                status: score.status,
                reason: resolvedScoreReason(score.note, correctionReasons.get(score.id)),
              }
            : null,
          draft: draft ? { value: Number(draft.value), note: draft.note } : null,
        };
      }),
    })),
  };
}

export async function saveResultDraft(actor: Actor, input: ResultEntryInput) {
  assertCanEnterResults(actor);
  const prepared = await prepareEntry(actor, input, new Date());
  if (prepared.existingScore) {
    throw new AppError("BUSINESS_RULE", "This result is already confirmed. Correct the confirmed value instead.");
  }
  const saved = await prisma.kpiResultDraft.upsert({
    where: {
      kpiId_userId_cycleKey: {
        kpiId: prepared.kpi.id,
        userId: prepared.employee.id,
        cycleKey: prepared.cycleKey,
      },
    },
    update: {
      value: new Prisma.Decimal(prepared.value),
      note: prepared.note,
      enteredById: actor.id,
      departmentId: prepared.kpi.departmentId,
    },
    create: {
      kpiId: prepared.kpi.id,
      userId: prepared.employee.id,
      departmentId: prepared.kpi.departmentId,
      cycleKey: prepared.cycleKey,
      value: new Prisma.Decimal(prepared.value),
      note: prepared.note,
      enteredById: actor.id,
    },
  });
  await prisma.$transaction(async (tx) => {
    await writeAudit(tx, {
      actorId: actor.id,
      action: "RESULT_DRAFT_SAVED",
      entityType: "KpiResultDraft",
      entityId: saved.id,
      after: {
        userId: prepared.employee.id,
        kpiId: prepared.kpi.id,
        cycleKey: prepared.cycleKey,
        value: prepared.value,
      },
    });
  });
  return { id: saved.id, value: Number(saved.value), confirmed: false };
}

export async function confirmResult(actor: Actor, input: ResultEntryInput) {
  assertCanEnterResults(actor);
  const now = new Date();
  const prepared = await prepareEntry(actor, input, now);
  const outcome = await prisma.$transaction(async (tx) => {
    const existing = await tx.kpiScore.findUnique({
      where: {
        kpiId_userId_cycleKey: {
          kpiId: prepared.kpi.id,
          userId: prepared.employee.id,
          cycleKey: prepared.cycleKey,
        },
      },
    });
    if (existing && Number(existing.value) !== prepared.value && !prepared.reason) {
      throw new AppError("VALIDATION_ERROR", "Enter a reason to correct a confirmed score");
    }
    if (existing && Number(existing.value) === prepared.value) {
      return {
        saved: existing,
        assigned: { created: 0, skipped: [], emails: [] },
        noticeId: null,
        corrected: false,
        unchanged: true,
      };
    }
    const targetAtTime = existing ? Number(existing.targetAtTime) : prepared.personalTarget;
    const thresholdAtTime = existing ? existing.thresholdAtTime : prepared.kpi.thresholdPct;
    const directionAtTime = existing ? existing.directionAtTime : prepared.kpi.direction;
    const scored = scoreResult({
      value: prepared.value,
      target: targetAtTime,
      direction: directionAtTime,
      thresholdPct: thresholdAtTime,
    });
    if (!scored.ok) {
      throw new AppError("VALIDATION_ERROR", scored.message);
    }
    const bounds = existing
      ? { cycleStart: existing.cycleStart, cycleEnd: existing.cycleEnd }
      : prepared.bounds;
    const saved = existing
      ? await tx.kpiScore.update({
          where: { id: existing.id },
          data: {
            value: new Prisma.Decimal(prepared.value),
            achievementPct: new Prisma.Decimal(scored.achievementPct),
            status: scored.status,
            note: prepared.note ?? existing.note,
          },
        })
      : await tx.kpiScore.create({
          data: {
            kpiId: prepared.kpi.id,
            userId: prepared.employee.id,
            departmentId: prepared.kpi.departmentId,
            cycleKey: prepared.cycleKey,
            cycleStart: bounds.cycleStart,
            cycleEnd: bounds.cycleEnd,
            value: new Prisma.Decimal(prepared.value),
            targetAtTime: new Prisma.Decimal(targetAtTime),
            thresholdAtTime,
            directionAtTime,
            achievementPct: new Prisma.Decimal(scored.achievementPct),
            status: scored.status,
            note: prepared.note,
          },
        });
    await tx.kpiResultDraft.deleteMany({
      where: {
        kpiId: prepared.kpi.id,
        userId: prepared.employee.id,
        cycleKey: prepared.cycleKey,
      },
    });
    await writeAudit(tx, {
      actorId: actor.id,
      action: existing ? "SCORE_CORRECTED" : "SCORE_RECORDED",
      entityType: "KpiScore",
      entityId: saved.id,
      reason: existing ? prepared.reason : null,
      before: existing ? { value: Number(existing.value), status: existing.status } : null,
      after: {
        value: prepared.value,
        achievementPct: scored.achievementPct,
        status: scored.status,
        targetAtTime,
        thresholdAtTime,
      },
    });
    const assigned = await runAutoAssign(tx, saved.id, { now, recheckEditedCycle: Boolean(existing) });
    await recomputeImpact(tx, saved.userId, saved.kpiId);
    const noticeId = await notify(
      {
        userId: saved.userId,
        type: "KPI_SCORE_RECORDED",
        title: existing ? "KPI result corrected" : "KPI result recorded",
        body: existing
          ? `Your ${prepared.kpi.name} result for ${prepared.cycleKey} was corrected.`
          : `Your ${prepared.kpi.name} result for ${prepared.cycleKey} was recorded.`,
        link: `/kpis/${prepared.kpi.id}`,
        dedupeKey: `KPI_SCORE_RECORDED:${saved.id}:${saved.updatedAt.toISOString()}`,
      },
      tx,
    );
    return { saved, assigned, noticeId, corrected: Boolean(existing) };
  });
  for (const email of outcome.assigned.emails) {
    await deliverEmail(email.id, email.mandatory);
  }
  if (outcome.noticeId) {
    await deliverEmail(outcome.noticeId);
  }
  return {
    id: outcome.saved.id,
    value: Number(outcome.saved.value),
    achievementPct: Number(outcome.saved.achievementPct),
    status: outcome.saved.status,
    corrected: outcome.corrected,
    unchanged: "unchanged" in outcome ? outcome.unchanged : false,
  };
}

export async function saveScoreReason(actor: Actor, input: ScoreReasonInput) {
  assertCanEnterResults(actor);
  const reason = savedReason(input.reason);
  if (!reason) {
    throw new AppError("VALIDATION_ERROR", "Enter a reason");
  }
  const [employee, kpi] = await Promise.all([
    prisma.user.findUnique({
      where: { id: input.userId },
      select: { id: true, status: true, managerId: true, departmentId: true, role: true },
    }),
    prisma.kpi.findUnique({
      where: { id: input.kpiId },
      select: { id: true, departmentId: true, status: true, frequency: true },
    }),
  ]);
  if (!employee || employee.status !== "ACTIVE") {
    throw new AppError("NOT_FOUND", "Employee not found");
  }
  if (!kpi || kpi.status !== "ACTIVE") {
    throw new AppError("BUSINESS_RULE", "Choose an active KPI");
  }
  assertResultInScope(actor, employee, kpi.departmentId);
  if (actor.role === "MANAGER" && employee.id === actor.id) {
    throw new AppError("FORBIDDEN", "You can enter results only for your own team");
  }
  const timeZone = await getTimezone();
  const cycleKey = assertEndedCycle(input.cycleKey, kpi.frequency, new Date(), timeZone);
  return prisma.$transaction(async (tx) => {
    const score = await tx.kpiScore.findUnique({
      where: {
        kpiId_userId_cycleKey: {
          kpiId: kpi.id,
          userId: employee.id,
          cycleKey,
        },
      },
    });
    if (!score) {
      throw new AppError("BUSINESS_RULE", "Confirm the score before adding a reason");
    }
    const correctionReasons = await correctionReasonsForScores([score.id], tx);
    if (resolvedScoreReason(score.note, correctionReasons.get(score.id))) {
      throw new AppError("BUSINESS_RULE", "This reason is already saved");
    }
    const saved = await tx.kpiScore.update({
      where: { id: score.id },
      data: { note: reason },
    });
    return { id: saved.id, reason };
  });
}

export async function saveResultGrid(actor: Actor, input: ResultGridInput) {
  const results = [];
  for (const entry of input.entries) {
    const payload = { ...entry, cycleKey: input.cycleKey };
    results.push(input.confirm ? await confirmResult(actor, payload) : await saveResultDraft(actor, payload));
  }
  return { saved: results.length, confirmed: Boolean(input.confirm), results };
}

async function prepareEntry(actor: Actor, input: ResultEntryInput, now: Date) {
  const timeZone = await getTimezone();
  const value = assertRawValue(input.value);
  const [employee, kpi] = await Promise.all([
    prisma.user.findUnique({
      where: { id: input.userId },
      select: { id: true, status: true, managerId: true, departmentId: true, role: true },
    }),
    prisma.kpi.findUnique({
      where: { id: input.kpiId },
      select: {
        id: true,
        name: true,
        departmentId: true,
        status: true,
        frequency: true,
        target: true,
        thresholdPct: true,
        direction: true,
      },
    }),
  ]);
  if (!employee || employee.status !== "ACTIVE") {
    throw new AppError("NOT_FOUND", "Employee not found");
  }
  if (!kpi || kpi.status !== "ACTIVE") {
    throw new AppError("BUSINESS_RULE", "Choose an active KPI");
  }
  assertResultInScope(actor, employee, kpi.departmentId);
  if (employee.departmentId !== kpi.departmentId) {
    const existing = await prisma.kpiScore.findFirst({
      where: { kpiId: kpi.id, userId: employee.id },
      select: { id: true },
    });
    if (!existing) {
      throw new AppError("BUSINESS_RULE", "This employee is not in the KPI department");
    }
  }
  if (actor.role === "MANAGER" && employee.id === actor.id) {
    throw new AppError("FORBIDDEN", "You can enter results only for your own team");
  }
  const assignment = await prisma.kpiAssignment.findUnique({
    where: { kpiId_userId: { kpiId: kpi.id, userId: employee.id } },
  });
  if (!assignment || assignment.status !== "ACTIVE") {
    throw new AppError("BUSINESS_RULE", "This employee does not have this KPI");
  }
  const cycleKey = assertEndedCycle(input.cycleKey, kpi.frequency, now, timeZone);
  const existingScore = await prisma.kpiScore.findUnique({
    where: { kpiId_userId_cycleKey: { kpiId: kpi.id, userId: employee.id, cycleKey } },
    select: { id: true },
  });
  return {
    employee,
    kpi,
    value,
    cycleKey,
    note: blankToNull(input.note),
    existingScore,
    bounds: getCycleBounds(cycleKey, timeZone),
    personalTarget: Number(assignment.personalTarget),
    reason: blankToNull(input.reason),
  };
}

function blankToNull(value: string | null | undefined): string | null {
  const trimmed = value?.trim() ?? "";
  return trimmed ? trimmed : null;
}
