import type { Prisma, Role } from "@prisma/client";

import type { CreateUserInput, ListUsersQuery, UpdateUserInput } from "@/schemas/users";
import type { Actor } from "@/server/auth/actor";
import { AppError } from "@/server/lib/errors";
import { prisma } from "@/server/lib/db";
import { isMissingDepartmentArchiveColumn } from "@/server/lib/departmentSchema";
import {
  assertAssignableDepartment,
  assertAssignableManager,
  assertCanDeactivate,
  assertCanLeaveManagerRole,
  assertKeepsActiveAdmin,
  assertUniqueEmail,
  assertUniqueEmployeeCode,
  blankToNull,
  normalizeEmail,
  normalizeName,
  rolePlacement,
  type OrgUser,
} from "@/server/lib/orgRules";
import {
  assertAdmin,
  assertCanViewUser,
  userListWhere,
} from "@/server/policies/access";
import { writeAudit } from "@/server/services/audit.service";
import { deliverEmails, notify } from "@/server/services/notification.service";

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

export async function listOrgPickers(actor: Actor) {
  assertAdmin(actor);
  const managerQuery = {
    where: { status: "ACTIVE" as const, role: { in: ["MANAGER", "ADMIN"] as Role[] } },
    orderBy: { name: "asc" as const },
    select: { id: true, name: true, email: true, role: true, departmentId: true },
  };
  try {
    const [departments, managers] = await Promise.all([
      prisma.department.findMany({
        where: { status: "ACTIVE" },
        orderBy: { name: "asc" },
        select: { id: true, name: true },
      }),
      prisma.user.findMany(managerQuery),
    ]);
    return { departments, managers };
  } catch (error) {
    if (!isMissingDepartmentArchiveColumn(error)) {
      throw error;
    }
    const [departments, managers] = await Promise.all([
      prisma.department.findMany({
        orderBy: { name: "asc" },
        select: { id: true, name: true },
      }),
      prisma.user.findMany(managerQuery),
    ]);
    return { departments, managers };
  }
}

export async function createUser(actor: Actor, input: CreateUserInput) {
  assertAdmin(actor);
  const email = normalizeEmail(input.email);
  const name = normalizeName(input.name);
  const placement = rolePlacement({
    role: input.role,
    departmentId: input.departmentId ?? null,
    managerId: input.managerId ?? null,
  });
  const jobTitle = blankToNull(input.jobTitle);
  const employeeCode = blankToNull(input.employeeCode);

  const created = await prisma.$transaction(async (tx) => {
    const users = await loadOrgUsers(tx);
    assertUniqueEmail(email, users);
    assertUniqueEmployeeCode(
      employeeCode,
      await tx.user.findMany({ select: { id: true, employeeCode: true } }),
    );
    await assertPlacement(tx, input.role, placement);
    const saved = await tx.user.create({
      data: {
        name,
        email,
        role: input.role,
        status: "ACTIVE",
        departmentId: placement.departmentId,
        managerId: placement.managerId,
        jobTitle,
        employeeCode,
        passwordHash: null,
        welcomeSentAt: null,
      },
      include: userInclude,
    });
    await writeAudit(tx, {
      actorId: actor.id,
      action: "USER_CREATED",
      entityType: "User",
      entityId: saved.id,
      after: { email: saved.email, role: saved.role },
    });
    return saved;
  });
  return toUserDto(created);
}

export async function updateUser(actor: Actor, id: string, input: UpdateUserInput) {
  assertAdmin(actor);
  const notices: string[] = [];
  const updated = await prisma.$transaction(async (tx) => {
    const existing = await tx.user.findUnique({ where: { id }, include: userInclude });
    if (!existing) {
      throw new AppError("NOT_FOUND", "User not found");
    }
    const users = await loadOrgUsers(tx);
    const nextRole = input.role ?? existing.role;
    const nextEmail = input.email === undefined ? existing.email : normalizeEmail(input.email);
    const nextName = input.name === undefined ? existing.name : normalizeName(input.name);
    const placement = rolePlacement({
      role: nextRole,
      departmentId: input.departmentId === undefined ? existing.departmentId : input.departmentId,
      managerId: input.managerId === undefined ? existing.managerId : input.managerId,
    });
    const jobTitle = input.jobTitle === undefined ? existing.jobTitle : blankToNull(input.jobTitle);
    const employeeCode =
      input.employeeCode === undefined ? existing.employeeCode : blankToNull(input.employeeCode);

    assertUniqueEmail(nextEmail, users, existing.id);
    assertUniqueEmployeeCode(
      employeeCode,
      await tx.user.findMany({ select: { id: true, employeeCode: true } }),
      existing.id,
    );
    await assertPlacement(tx, nextRole, placement, existing.id);

    const activeReportCount = await tx.user.count({
      where: { managerId: existing.id, status: "ACTIVE" },
    });
    const headedDepartment = await tx.department.findUnique({
      where: { managerId: existing.id },
      select: { id: true, name: true, status: true, managerId: true },
    });
    assertCanLeaveManagerRole({
      user: toOrgUser(existing),
      nextRole,
      nextStatus: existing.status,
      activeReportCount,
      headedDepartment,
    });
    assertKeepsActiveAdmin(
      users.map((user) =>
        user.id === existing.id ? { ...user, role: nextRole, email: nextEmail } : user,
      ),
    );

    const saved = await tx.user.update({
      where: { id: existing.id },
      data: {
        name: nextName,
        email: nextEmail,
        role: nextRole,
        departmentId: placement.departmentId,
        managerId: placement.managerId,
        jobTitle,
        employeeCode,
      },
      include: userInclude,
    });

    if (existing.email !== saved.email) {
      await writeAudit(tx, {
        actorId: actor.id,
        action: "USER_EMAIL_CHANGED",
        entityType: "User",
        entityId: saved.id,
        before: { email: existing.email },
        after: { email: saved.email },
      });
      notices.push(
        ...(await alertAdmins(tx, {
          title: "Email changed",
          body: `${existing.email} now signs in as ${saved.email}.`,
          dedupePrefix: `USER_EMAIL_CHANGED:${saved.id}:${saved.email}`,
        })),
      );
    }
    if (existing.role !== saved.role) {
      await writeAudit(tx, {
        actorId: actor.id,
        action: "ROLE_CHANGED",
        entityType: "User",
        entityId: saved.id,
        before: { role: existing.role },
        after: { role: saved.role },
      });
      notices.push(
        ...(await alertAdmins(tx, {
          title: "Role changed",
          body: `${saved.email} is now ${saved.role}.`,
          dedupePrefix: `ROLE_CHANGED:${saved.id}:${saved.role}:${Date.now()}`,
        })),
      );
    }
    if (existing.departmentId !== saved.departmentId || existing.managerId !== saved.managerId) {
      await writeAudit(tx, {
        actorId: actor.id,
        action: "USER_TRANSFERRED",
        entityType: "User",
        entityId: saved.id,
        before: { departmentId: existing.departmentId, managerId: existing.managerId },
        after: { departmentId: saved.departmentId, managerId: saved.managerId },
      });
    }
    if (
      existing.name !== saved.name ||
      existing.jobTitle !== saved.jobTitle ||
      existing.employeeCode !== saved.employeeCode
    ) {
      await writeAudit(tx, {
        actorId: actor.id,
        action: "USER_UPDATED",
        entityType: "User",
        entityId: saved.id,
        before: {
          name: existing.name,
          jobTitle: existing.jobTitle,
          employeeCode: existing.employeeCode,
        },
        after: {
          name: saved.name,
          jobTitle: saved.jobTitle,
          employeeCode: saved.employeeCode,
        },
      });
    }
    return saved;
  });
  await deliverEmails(notices, true);
  return toUserDto(updated);
}

export async function deactivateUser(actor: Actor, id: string) {
  assertAdmin(actor);
  const notices: string[] = [];
  const updated = await prisma.$transaction(async (tx) => {
    const existing = await tx.user.findUnique({ where: { id }, include: userInclude });
    if (!existing) {
      throw new AppError("NOT_FOUND", "User not found");
    }
    const users = await loadOrgUsers(tx);
    const activeReportCount = await tx.user.count({
      where: { managerId: existing.id, status: "ACTIVE" },
    });
    const headedDepartment = await tx.department.findUnique({
      where: { managerId: existing.id },
      select: { id: true, name: true, status: true, managerId: true },
    });
    assertCanDeactivate({
      user: toOrgUser(existing),
      users,
      activeReportCount,
      headedDepartment,
    });
    const saved = await tx.user.update({
      where: { id: existing.id },
      data: { status: "INACTIVE", deactivatedAt: new Date() },
      include: userInclude,
    });
    await tx.assignment.updateMany({
      where: {
        userId: saved.id,
        status: { in: ["ASSIGNED", "IN_PROGRESS", "PENDING_REVIEW"] },
      },
      data: { status: "CANCELLED" },
    });
    await writeAudit(tx, {
      actorId: actor.id,
      action: "USER_DEACTIVATED",
      entityType: "User",
      entityId: saved.id,
    });
    if (existing.managerId) {
      const noticeId = await notify(
        {
          userId: existing.managerId,
          type: "GENERIC",
          title: "Employee deactivated",
          body: `${existing.name} was set inactive.`,
          dedupeKey: `USER_DEACTIVATED:${saved.id}:${saved.deactivatedAt?.toISOString() ?? ""}`,
        },
        tx,
      );
      if (noticeId) {
        notices.push(noticeId);
      }
    }
    return saved;
  });
  await deliverEmails(notices);
  return toUserDto(updated);
}

export async function reactivateUser(actor: Actor, id: string) {
  assertAdmin(actor);
  const updated = await prisma.$transaction(async (tx) => {
    const existing = await tx.user.findUnique({ where: { id }, include: userInclude });
    if (!existing) {
      throw new AppError("NOT_FOUND", "User not found");
    }
    if (existing.status !== "INACTIVE") {
      throw new AppError("BUSINESS_RULE", "This user is already active");
    }
    if (existing.role !== "ADMIN") {
      const department = existing.departmentId
        ? await tx.department.findUnique({
            where: { id: existing.departmentId },
            select: { id: true, name: true, status: true, managerId: true },
          })
        : null;
      assertAssignableDepartment(department);
    }
    const saved = await tx.user.update({
      where: { id: existing.id },
      data: { status: "ACTIVE", deactivatedAt: null },
      include: userInclude,
    });
    await writeAudit(tx, {
      actorId: actor.id,
      action: "USER_REACTIVATED",
      entityType: "User",
      entityId: saved.id,
    });
    return saved;
  });
  return toUserDto(updated);
}

async function loadOrgUsers(tx: Prisma.TransactionClient): Promise<OrgUser[]> {
  return tx.user.findMany({
    select: { id: true, email: true, role: true, status: true, departmentId: true, managerId: true },
  });
}

async function assertPlacement(
  tx: Prisma.TransactionClient,
  role: Role,
  placement: { departmentId: string | null; managerId: string | null },
  userId?: string,
) {
  if (role === "ADMIN") {
    return;
  }
  const department = placement.departmentId
    ? await tx.department.findUnique({
        where: { id: placement.departmentId },
        select: { id: true, name: true, status: true, managerId: true },
      })
    : null;
  assertAssignableDepartment(department);
  if (placement.managerId) {
    const manager = await tx.user.findUnique({
      where: { id: placement.managerId },
      select: { id: true, email: true, role: true, status: true, departmentId: true, managerId: true },
    });
    if (!manager) {
      throw new AppError("NOT_FOUND", "Manager not found");
    }
    assertAssignableManager(manager, userId);
  }
}

async function alertAdmins(
  tx: Prisma.TransactionClient,
  input: { title: string; body: string; dedupePrefix: string },
): Promise<string[]> {
  const admins = await tx.user.findMany({
    where: { role: "ADMIN", status: "ACTIVE" },
    select: { id: true },
  });
  const ids: string[] = [];
  for (const admin of admins) {
    const noticeId = await notify(
      {
        userId: admin.id,
        type: "ROLE_CHANGED_ALERT",
        title: input.title,
        body: input.body,
        dedupeKey: `${input.dedupePrefix}:${admin.id}`,
      },
      tx,
    );
    if (noticeId) {
      ids.push(noticeId);
    }
  }
  return ids;
}

function toOrgUser(user: {
  id: string;
  email: string;
  role: Role;
  status: "ACTIVE" | "INACTIVE";
  departmentId: string | null;
  managerId: string | null;
}): OrgUser {
  return user;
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
