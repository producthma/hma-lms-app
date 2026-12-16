import type { Prisma } from "@prisma/client";

import type { Actor } from "@/server/auth/actor";
import { AppError } from "@/server/lib/errors";
import { prisma } from "@/server/lib/db";
import {
  assertCanViewUser,
  userListWhere,
} from "@/server/policies/access";
import type { ListUsersQuery } from "@/schemas/users";

const userInclude = {
  department: { select: { id: true, name: true } },
  manager: { select: { id: true, name: true, email: true } },
} satisfies Prisma.UserInclude;

type UserWithRelations = Prisma.UserGetPayload<{ include: typeof userInclude }>;

export async function getMe(actor: Actor) {
  const user = await prisma.user.findUnique({
    where: { id: actor.id },
    include: userInclude,
  });
  if (!user || user.status !== "ACTIVE") {
    throw new AppError("UNAUTHENTICATED", "This account is inactive");
  }
  const unreadNotificationCount = await prisma.notification.count({
    where: { userId: actor.id, readAt: null },
  });
  return { ...toUserDto(user), unreadNotificationCount };
}

export async function updateMe(
  actor: Actor,
  input: { name?: string; emailNotifications?: boolean },
) {
  const data: Prisma.UserUpdateInput = {};
  if (input.name !== undefined) {
    data.name = input.name;
  }
  if (input.emailNotifications !== undefined) {
    data.emailNotifications = input.emailNotifications;
  }
  const user = await prisma.user.update({
    where: { id: actor.id },
    data,
    include: userInclude,
  });
  return toUserDto(user);
}

export async function listUsers(actor: Actor, query: ListUsersQuery) {
  const where = userListWhere(actor, query);
  const orderBy = userOrderBy(query.sort);
  const [total, users, pendingWelcomeCount] = await Promise.all([
    prisma.user.count({ where }),
    prisma.user.findMany({
      where,
      include: userInclude,
      orderBy,
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
    }),
    prisma.user.count({
      where: {
        ...where,
        status: "ACTIVE",
        passwordHash: null,
        welcomeSentAt: null,
      },
    }),
  ]);

  return {
    users: users.map(toUserDto),
    pendingWelcomeCount,
    meta: { page: query.page, pageSize: query.pageSize, total },
  };
}

export async function getUser(actor: Actor, id: string) {
  const user = await prisma.user.findUnique({
    where: { id },
    include: userInclude,
  });
  if (!user) {
    throw new AppError("NOT_FOUND", "User not found");
  }
  assertCanViewUser(actor, { id: user.id, managerId: user.managerId });
  const assignmentCounts = await prisma.assignment.groupBy({
    by: ["status"],
    where: { userId: id },
    _count: { _all: true },
  });
  return {
    ...toUserDto(user),
    assignmentSummary: assignmentCounts.map((row) => ({
      status: row.status,
      count: row._count._all,
    })),
  };
}

function toUserDto(user: UserWithRelations) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    status: user.status,
    jobTitle: user.jobTitle,
    employeeCode: user.employeeCode,
    emailNotifications: user.emailNotifications,
    hasPassword: user.passwordHash !== null,
    welcomeSentAt: user.welcomeSentAt?.toISOString() ?? null,
    deactivatedAt: user.deactivatedAt?.toISOString() ?? null,
    department: user.department,
    manager: user.manager,
    createdAt: user.createdAt.toISOString(),
    updatedAt: user.updatedAt.toISOString(),
  };
}

function userOrderBy(sort: string | undefined): Prisma.UserOrderByWithRelationInput {
  if (!sort) {
    return { name: "asc" };
  }
  const [field, direction] = sort.split(":");
  if (direction !== "asc" && direction !== "desc") {
    throw new AppError("VALIDATION_ERROR", "Invalid sort");
  }
  if (
    field === "name" ||
    field === "email" ||
    field === "role" ||
    field === "status" ||
    field === "createdAt"
  ) {
    return { [field]: direction };
  }
  throw new AppError("VALIDATION_ERROR", "Invalid sort");
}
