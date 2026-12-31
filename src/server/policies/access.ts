import type { Prisma, Role, UserStatus } from "@prisma/client";

import type { Actor } from "@/server/auth/actor";
import { AppError } from "@/server/lib/errors";
import { prisma } from "@/server/lib/db";

export function canViewUser(
  actor: Actor,
  target: { id: string; managerId: string | null },
): boolean {
  if (actor.role === "ADMIN") {
    return true;
  }
  if (actor.id === target.id) {
    return true;
  }
  return actor.role === "MANAGER" && target.managerId === actor.id;
}

/**
 * Assignment scope. Admins can reach every user. Managers can reach every
 * user in their own department, including themselves. Employees can reach
 * only themselves. A manager with no department can reach only themselves.
 */
export function canManageLearner(
  actor: Actor,
  target: { id: string; departmentId: string | null },
): boolean {
  if (actor.role === "ADMIN") {
    return true;
  }
  if (actor.id === target.id) {
    return true;
  }
  return (
    actor.role === "MANAGER" &&
    actor.departmentId != null &&
    target.departmentId === actor.departmentId
  );
}

export function canAccessAdmin(actor: Actor): boolean {
  return actor.role === "ADMIN";
}

export function canAccessManagerArea(actor: Actor): boolean {
  return actor.role === "MANAGER" || actor.role === "ADMIN";
}

export function assertAdmin(actor: Actor): void {
  if (!canAccessAdmin(actor)) {
    throw new AppError("FORBIDDEN", "Admin access is required");
  }
}

export function canDeleteCourses(actor: Actor): boolean {
  return actor.role === "ADMIN";
}

export function assertCanDeleteCourses(actor: Actor): void {
  if (!canDeleteCourses(actor)) {
    throw new AppError("FORBIDDEN", "Only an admin can delete a course");
  }
}

export function assertCanViewUser(
  actor: Actor,
  target: { id: string; managerId: string | null },
): void {
  if (!canViewUser(actor, target)) {
    throw new AppError("FORBIDDEN", "You cannot view this user");
  }
}

/**
 * Active users who report to this actor. Admins are not team-scoped:
 * they receive every active user id.
 */
export async function getTeamUserIds(actor: Actor): Promise<string[]> {
  if (actor.role === "ADMIN") {
    const users = await prisma.user.findMany({
      where: { status: "ACTIVE" },
      select: { id: true },
    });
    return users.map((user) => user.id);
  }

  const reports = await prisma.user.findMany({
    where: { managerId: actor.id, status: "ACTIVE" },
    select: { id: true },
  });
  return reports.map((user) => user.id);
}

export function assertActiveUser<T extends { status: UserStatus }>(
  user: T | null,
): asserts user is T {
  if (!user || user.status !== "ACTIVE") {
    throw new AppError("UNAUTHENTICATED", "This account is inactive");
  }
}

export function userListWhere(
  actor: Actor,
  query: {
    q?: string;
    role?: Role;
    departmentId?: string;
    managerId?: string;
    status?: UserStatus;
    welcomePending: boolean;
    includeInactive: boolean;
  },
): Prisma.UserWhereInput {
  if (actor.role === "EMPLOYEE") {
    throw new AppError("FORBIDDEN", "You cannot list users");
  }

  const where: Prisma.UserWhereInput = {};
  const and: Prisma.UserWhereInput[] = [];

  if (actor.role === "MANAGER") {
    and.push({ OR: [{ id: actor.id }, { managerId: actor.id }] });
  }
  if (query.managerId) {
    and.push({ managerId: query.managerId });
  }
  if (query.q) {
    and.push({
      OR: [
        { name: { contains: query.q, mode: "insensitive" } },
        { email: { contains: query.q, mode: "insensitive" } },
      ],
    });
  }
  if (and.length > 0) {
    where.AND = and;
  }
  if (query.role) {
    where.role = query.role;
  }
  if (query.departmentId) {
    where.departmentId = query.departmentId;
  }
  if (query.welcomePending) {
    where.passwordHash = null;
    where.welcomeSentAt = null;
    where.status = "ACTIVE";
  } else if (query.status) {
    where.status = query.status;
  } else if (!query.includeInactive) {
    where.status = "ACTIVE";
  }

  return where;
}
