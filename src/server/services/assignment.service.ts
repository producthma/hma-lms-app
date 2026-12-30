import type { AssignmentStatus, Prisma, Role } from "@prisma/client";

import type { Actor } from "@/server/auth/actor";
import { AppError } from "@/server/lib/errors";
import { getOverloadWarnAt } from "@/server/lib/settings";
import { prisma } from "@/server/lib/db";
import { canManageLearner, canViewUser } from "@/server/policies/access";
import { deliverEmails, notify } from "@/server/services/notification.service";
import {
  endOfZonedDay,
  isActiveAssignment,
  isLate,
  isOverdue,
  previousCompletion,
  resetAttemptAllowance,
  type AssignmentStatusName,
} from "@/server/lib/trainingRules";

const activeStatuses: AssignmentStatus[] = ["ASSIGNED", "IN_PROGRESS", "PENDING_REVIEW"];

export type AssignTarget = "ALL_EMPLOYEES" | "ALL_MANAGERS" | "DEPARTMENT" | "INDIVIDUALS";

export type AssignTrainingInput = {
  userId?: string;
  userIds?: string[];
  target?: AssignTarget;
  courseId: string;
  deadline?: string | null;
  mandatory?: boolean;
  kpiId?: string | null;
};

export type AssignTrainingResult = {
  id?: string;
  assigned: number;
  skipped: number;
  assignmentIds: string[];
};

export async function listAssignments(
  actor: Actor,
  filters: {
    userId?: string;
    courseId?: string;
    status?: AssignmentStatusName;
    source?: "KPI_AUTO" | "MANAGER" | "SELF";
    kpiId?: string;
    overdue?: boolean;
    from?: Date;
    to?: Date;
    mine?: boolean;
  },
  now = new Date(),
) {
  const where = await assignmentWhere(actor, filters);
  const rows = await prisma.assignment.findMany({
    where,
    include: assignmentInclude,
    orderBy: { createdAt: "desc" },
  });
  const history = await prisma.assignment.findMany({
    where: { userId: { in: rows.map((row) => row.userId) }, status: "COMPLETED" },
    select: { userId: true, courseId: true, status: true, completedAt: true },
  });
  return rows
    .map((row) => toAssignment(row, history.filter((item) => item.userId === row.userId), now))
    .filter((row) => (filters.overdue ? row.isOverdue : true));
}

export async function overloadWarnings(actor: Actor) {
  if (actor.role === "EMPLOYEE") {
    throw new AppError("FORBIDDEN", "Managers and admins can view overload warnings");
  }
  const warnAt = await getOverloadWarnAt();
  const users = await prisma.user.findMany({
    where: actor.role === "ADMIN" ? { status: "ACTIVE" } : departmentScope(actor),
    select: { id: true, name: true },
  });
  const counts = await prisma.assignment.groupBy({
    by: ["userId"],
    where: { userId: { in: users.map((user) => user.id) }, status: { in: activeStatuses } },
    _count: { _all: true },
  });
  return counts.flatMap((row) => {
    if (row._count._all <= warnAt) {
      return [];
    }
    const user = users.find((item) => item.id === row.userId);
    return user ? [{ user, activeCount: row._count._all, warnAt }] : [];
  });
}

export async function getAssignment(actor: Actor, id: string, now = new Date()) {
  const row = await prisma.assignment.findUnique({ where: { id }, include: assignmentInclude });
  if (!row || !canSeeAssignment(actor, row.user)) {
    throw new AppError("NOT_FOUND", "Training not found");
  }
  const history = await prisma.assignment.findMany({
    where: { userId: row.userId, courseId: row.courseId, status: "COMPLETED" },
    select: { userId: true, courseId: true, status: true, completedAt: true },
  });
  return toAssignment(row, history, now);
}

export async function assignTraining(actor: Actor, input: AssignTrainingInput): Promise<AssignTrainingResult> {
  assertManager(actor);
  const target = resolveTarget(actor, input);
  const course = await prisma.course.findUnique({ where: { id: input.courseId } });
  if (!course || course.status !== "PUBLISHED") {
    throw new AppError("BUSINESS_RULE", "Only a published course can be assigned");
  }
  const deadline = input.deadline ? parseDeadline(input.deadline) : null;
  const mandatory = input.mandatory ?? true;
  const single = target === "INDIVIDUALS" && (input.userIds?.length ?? (input.userId ? 1 : 0)) === 1 && !input.target;

  const outcome = await prisma.$transaction(
    async (tx) => {
      const people = await loadTargets(tx, actor, target, input);
      if (people.length === 0) {
        throw new AppError("BUSINESS_RULE", "No active people match this assignment");
      }
      const existing = await tx.assignment.findMany({
        where: {
          courseId: input.courseId,
          userId: { in: people.map((person) => person.id) },
          status: { in: activeStatuses },
        },
        select: { userId: true },
      });
      const taken = new Set(existing.map((row) => row.userId));
      const fresh = people.filter((person) => !taken.has(person.id));
      if (single && fresh.length === 0) {
        throw new AppError("CONFLICT", "This person already has this course assigned");
      }
      if (fresh.length === 0) {
        return { assigned: 0, skipped: people.length, created: [] as { id: string; userId: string }[] };
      }
      const created = await tx.assignment.createManyAndReturn({
        data: fresh.map((person) => ({
          userId: person.id,
          courseId: input.courseId,
          source: "MANAGER" as const,
          assignedById: actor.id,
          deadline,
          mandatory,
          triggeringKpiId: input.kpiId ?? null,
          status: "ASSIGNED" as const,
        })),
      });
      await tx.auditLog.createMany({
        data: created.map((row) => ({
          actorId: actor.id,
          action: "ASSIGNMENT_CREATED_MANUAL",
          entityType: "Assignment",
          entityId: row.id,
          after: { userId: row.userId, courseId: input.courseId },
        })),
      });
      if (!single) {
        await tx.auditLog.create({
          data: {
            actorId: actor.id,
            action: "ASSIGNMENT_BULK_CREATED",
            entityType: "Course",
            entityId: input.courseId,
            after: {
              target,
              courseId: input.courseId,
              assigned: created.length,
              skipped: people.length - created.length,
            },
          },
        });
      }
      await tx.notification.createMany({
        data: created.map((row) => ({
          userId: row.userId,
          type: "ASSIGNMENT_CREATED",
          title: "Training assigned",
          body: `${course.title} was assigned to you.`,
          link: `/training/${row.id}`,
          dedupeKey: `ASSIGNMENT_CREATED:${row.id}`,
        })),
        skipDuplicates: true,
      });
      return {
        assigned: created.length,
        skipped: people.length - created.length,
        created: created.map((row) => ({ id: row.id, userId: row.userId })),
      };
    },
    { timeout: 20000 },
  );

  if (outcome.created.length > 0) {
    const notices = await prisma.notification.findMany({
      where: { dedupeKey: { in: outcome.created.map((row) => `ASSIGNMENT_CREATED:${row.id}`) } },
      select: { id: true },
    });
    await deliverEmails(
      notices.map((row) => row.id),
      mandatory,
    );
  }

  return {
    id: outcome.created[0]?.id,
    assigned: outcome.assigned,
    skipped: outcome.skipped,
    assignmentIds: outcome.created.map((row) => row.id),
  };
}

export async function updateAssignment(actor: Actor, id: string, input: { deadline?: string | null; mandatory?: boolean }) {
  const row = await manageable(actor, id);
  const deadline = input.deadline === undefined ? undefined : input.deadline ? parseDeadline(input.deadline) : null;
  const updated = await prisma.assignment.update({
    where: { id: row.id },
    data: {
      deadline,
      mandatory: input.mandatory,
    },
  });
  await prisma.auditLog.create({
    data: {
      actorId: actor.id,
      action: "ASSIGNMENT_UPDATED",
      entityType: "Assignment",
      entityId: row.id,
      before: { deadline: row.deadline, mandatory: row.mandatory },
      after: { deadline: updated.deadline, mandatory: updated.mandatory },
    },
  });
  await notify({
    userId: row.userId,
    type: "ASSIGNMENT_UPDATED",
    title: "Training updated",
    body: "A deadline or requirement changed.",
    link: `/training/${row.id}`,
    dedupeKey: `ASSIGNMENT_UPDATED:${row.id}:${updated.deadline?.toISOString() ?? "none"}:${updated.mandatory}`,
  });
  return { id: updated.id };
}

export async function removeAssignment(actor: Actor, id: string, reason: string) {
  if (!reason.trim()) {
    throw new AppError("VALIDATION_ERROR", "A reason is required");
  }
  const row = await manageable(actor, id);
  await prisma.assignment.update({
    where: { id: row.id },
    data: { status: "REMOVED", removedReason: reason.trim(), removedAt: new Date() },
  });
  await prisma.auditLog.create({
    data: {
      actorId: actor.id,
      action: "ASSIGNMENT_REMOVED",
      entityType: "Assignment",
      entityId: row.id,
      reason: reason.trim(),
    },
  });
  await notify({
    userId: row.userId,
    type: "ASSIGNMENT_REMOVED",
    title: "Training removed",
    body: "Your manager removed this training.",
    link: "/training",
    dedupeKey: `ASSIGNMENT_REMOVED:${row.id}`,
  });
  return { id: row.id, status: "REMOVED" as const };
}

export async function swapCourse(actor: Actor, id: string, newCourseId: string, reason?: string) {
  const row = await manageable(actor, id);
  await removeAssignment(actor, row.id, reason?.trim() || "Swapped to another course");
  return assignTraining(actor, {
    userId: row.userId,
    courseId: newCourseId,
    deadline: row.deadline?.toISOString() ?? null,
    mandatory: row.mandatory,
    kpiId: row.triggeringKpiId,
  });
}

export async function resetAttempts(actor: Actor, id: string) {
  const row = await manageable(actor, id);
  const course = await prisma.course.findUnique({ where: { id: row.courseId }, include: { assessment: true } });
  const maxAttempts = course?.assessment?.maxAttempts ?? 3;
  const left = maxAttempts + row.attemptsBonus - row.attemptsUsed;
  if (row.status !== "FAILED" && left > 0) {
    throw new AppError("BUSINESS_RULE", "Attempts can be reset when training has failed or no attempts remain");
  }
  const next = resetAttemptAllowance(maxAttempts, row.attemptsBonus);
  await prisma.assignment.update({
    where: { id: row.id },
    data: { attemptsBonus: next.attemptsBonus, status: next.status },
  });
  await prisma.auditLog.create({
    data: {
      actorId: actor.id,
      action: "ATTEMPTS_RESET",
      entityType: "Assignment",
      entityId: row.id,
      before: { attemptsBonus: row.attemptsBonus, status: row.status },
      after: next,
    },
  });
  return { id: row.id, ...next };
}

const assignmentInclude = {
  user: { select: { id: true, name: true, managerId: true, departmentId: true } },
  course: {
    select: {
      id: true,
      title: true,
      courseCode: true,
      contents: { where: { active: true }, select: { id: true } },
    },
  },
  triggeringKpi: { select: { id: true, name: true } },
  progress: { select: { contentId: true } },
  attempts: { select: { scorePct: true, status: true } },
} satisfies Prisma.AssignmentInclude;

async function assignmentWhere(actor: Actor, filters: { userId?: string; courseId?: string; status?: AssignmentStatusName; source?: "KPI_AUTO" | "MANAGER" | "SELF"; kpiId?: string; from?: Date; to?: Date; mine?: boolean }): Promise<Prisma.AssignmentWhereInput> {
  if (filters.userId) {
    const target = await prisma.user.findUnique({
      where: { id: filters.userId },
      select: { id: true, managerId: true, departmentId: true },
    });
    if (!target || !canSeeAssignment(actor, target)) {
      throw new AppError("FORBIDDEN", "You cannot view these assignments");
    }
  }
  const scopedUser = actor.role === "EMPLOYEE" || filters.mine ? actor.id : filters.userId;
  return {
    userId: scopedUser,
    user: scopedUser ? undefined : actor.role === "MANAGER" ? departmentScope(actor) : undefined,
    courseId: filters.courseId,
    status: filters.status,
    source: filters.source,
    triggeringKpiId: filters.kpiId,
    createdAt: filters.from || filters.to ? { gte: filters.from, lte: filters.to } : undefined,
  };
}

async function manageable(actor: Actor, id: string) {
  assertManager(actor);
  const row = await prisma.assignment.findUnique({
    where: { id },
    include: { user: { select: { id: true, managerId: true, departmentId: true } } },
  });
  if (!row || (!isActiveAssignment(row.status) && row.status !== "FAILED")) {
    throw new AppError("NOT_FOUND", "Training not found");
  }
  if (!canManageLearner(actor, row.user)) {
    throw new AppError("FORBIDDEN", "You cannot change this training");
  }
  return row;
}

function toAssignment(
  row: Prisma.AssignmentGetPayload<{ include: typeof assignmentInclude }>,
  history: { courseId: string; status: AssignmentStatusName; completedAt: Date | null }[],
  now: Date,
) {
  const viewed = new Set(row.progress.map((item) => item.contentId));
  const total = row.course.contents.length;
  const progressPct = total === 0 ? 0 : Math.round((row.course.contents.filter((item) => viewed.has(item.id)).length / total) * 100);
  const scores = row.attempts.map((attempt) => (attempt.scorePct == null ? null : Number(attempt.scorePct))).filter((score): score is number => score != null);
  const earlier = history.filter((item) => item.courseId === row.courseId && item.completedAt && row.completedAt?.getTime() !== item.completedAt.getTime());
  return {
    id: row.id,
    status: row.status,
    source: row.source,
    mandatory: row.mandatory,
    deadline: row.deadline,
    isOverdue: isOverdue({ deadline: row.deadline, status: row.status, now }),
    isLate: isLate({ deadline: row.deadline, completedAt: row.completedAt }),
    progressPct,
    bestScorePct: scores.length === 0 ? null : Math.max(...scores),
    previouslyCompletedAt: previousCompletion(earlier, row.courseId),
    user: row.user,
    course: { id: row.course.id, title: row.course.title, courseCode: row.course.courseCode },
    kpi: row.triggeringKpi,
  };
}

function assertManager(actor: Actor) {
  if (actor.role === "EMPLOYEE") {
    throw new AppError("FORBIDDEN", "Managers and admins can assign training");
  }
}

function canSeeAssignment(
  actor: Actor,
  target: { id: string; managerId: string | null; departmentId: string | null },
): boolean {
  if (actor.role === "MANAGER") {
    return canManageLearner(actor, target);
  }
  return canViewUser(actor, target);
}

function departmentScope(actor: Actor): Prisma.UserWhereInput {
  if (!actor.departmentId) {
    return { id: actor.id, status: "ACTIVE" };
  }
  return { departmentId: actor.departmentId, status: "ACTIVE" };
}

function resolveTarget(actor: Actor, input: AssignTrainingInput): AssignTarget {
  if (input.target) {
    if (actor.role === "MANAGER" && (input.target === "ALL_EMPLOYEES" || input.target === "ALL_MANAGERS")) {
      throw new AppError("FORBIDDEN", "Managers can assign only within their department");
    }
    if (actor.role === "ADMIN" && input.target === "DEPARTMENT") {
      throw new AppError("VALIDATION_ERROR", "Admins assign to employees, managers, or individuals");
    }
    return input.target;
  }
  if (input.userIds && input.userIds.length > 0) {
    return "INDIVIDUALS";
  }
  if (input.userId) {
    return "INDIVIDUALS";
  }
  throw new AppError("VALIDATION_ERROR", "Choose who should receive this course");
}

async function loadTargets(
  tx: Prisma.TransactionClient,
  actor: Actor,
  target: AssignTarget,
  input: AssignTrainingInput,
) {
  if (target === "ALL_EMPLOYEES") {
    return tx.user.findMany({
      where: { status: "ACTIVE", role: "EMPLOYEE" },
      select: { id: true, departmentId: true, status: true, role: true },
    });
  }
  if (target === "ALL_MANAGERS") {
    return tx.user.findMany({
      where: { status: "ACTIVE", role: "MANAGER" },
      select: { id: true, departmentId: true, status: true, role: true },
    });
  }
  if (target === "DEPARTMENT") {
    if (actor.role !== "MANAGER" || !actor.departmentId) {
      throw new AppError("FORBIDDEN", "You cannot assign training to this person");
    }
    return tx.user.findMany({
      where: { status: "ACTIVE", departmentId: actor.departmentId },
      select: { id: true, departmentId: true, status: true, role: true },
    });
  }

  const ids = uniqueIds(input.userIds?.length ? input.userIds : input.userId ? [input.userId] : []);
  if (ids.length === 0) {
    throw new AppError("VALIDATION_ERROR", "Choose at least one person");
  }
  const people = await tx.user.findMany({
    where: { id: { in: ids } },
    select: { id: true, departmentId: true, status: true, role: true },
  });
  if (people.length !== ids.length) {
    throw new AppError("FORBIDDEN", "You cannot assign training to this person");
  }
  for (const person of people) {
    if (person.status !== "ACTIVE" || !canAssignTo(actor, person)) {
      throw new AppError("FORBIDDEN", "You cannot assign training to this person");
    }
  }
  return people;
}

function canAssignTo(actor: Actor, target: { id: string; departmentId: string | null; status: string; role: Role }): boolean {
  void target.role;
  if (actor.role === "ADMIN") {
    return target.status === "ACTIVE";
  }
  return canManageLearner(actor, target);
}

function uniqueIds(ids: string[]): string[] {
  return [...new Set(ids.filter(Boolean))];
}

function parseDeadline(value: string): Date {
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return endOfZonedDay(value);
  }
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    throw new AppError("VALIDATION_ERROR", "Deadline is not a valid date");
  }
  return parsed;
}
