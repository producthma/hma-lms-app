import type { Actor } from "@/server/auth/actor";
import { prisma } from "@/server/lib/db";
import { isMissingDepartmentArchiveColumn } from "@/server/lib/departmentSchema";
import { AppError } from "@/server/lib/errors";
import {
  assertActiveManagerHead,
  assertCanArchiveDepartment,
  assertDepartmentName,
  assertHeadAvailable,
  assertUniqueDepartmentName,
} from "@/server/lib/orgRules";
import { assertAdmin } from "@/server/policies/access";
import { writeAudit } from "@/server/services/audit.service";
import type { CreateDepartmentInput, UpdateDepartmentInput } from "@/schemas/departments";

const departmentInclude = {
  manager: { select: { id: true, name: true, email: true } },
} as const;

export async function listDepartments(actor: Actor) {
  void actor;
  try {
    const departments = await prisma.department.findMany({
      orderBy: { name: "asc" },
      include: departmentInclude,
    });
    return departments.map(toDepartmentDto);
  } catch (error) {
    if (!isMissingDepartmentArchiveColumn(error)) {
      throw error;
    }
    const departments = await prisma.department.findMany({
      orderBy: { name: "asc" },
      select: {
        id: true,
        name: true,
        manager: { select: { id: true, name: true, email: true } },
      },
    });
    return departments.map((department) =>
      toDepartmentDto({ ...department, status: "ACTIVE" }),
    );
  }
}

export async function createDepartment(actor: Actor, input: CreateDepartmentInput) {
  assertAdmin(actor);
  const name = assertDepartmentName(input.name);
  if (input.managerId) {
    throw new AppError(
      "BUSINESS_RULE",
      "Create the department first, add an active manager to it, then set the head",
    );
  }

  return prisma.$transaction(async (tx) => {
    const departments = await tx.department.findMany({
      select: { id: true, name: true, status: true, managerId: true },
    });
    assertUniqueDepartmentName(name, departments);
    const saved = await tx.department.create({
      data: { name, status: "ACTIVE" },
      include: departmentInclude,
    });
    await writeAudit(tx, {
      actorId: actor.id,
      action: "DEPARTMENT_CREATED",
      entityType: "Department",
      entityId: saved.id,
      after: { name: saved.name, managerId: saved.managerId, status: saved.status },
    });
    return toDepartmentDto(saved);
  });
}

export async function updateDepartment(actor: Actor, id: string, input: UpdateDepartmentInput) {
  assertAdmin(actor);
  return prisma.$transaction(async (tx) => {
    const existing = await tx.department.findUnique({
      where: { id },
      include: departmentInclude,
    });
    if (!existing) {
      throw new AppError("NOT_FOUND", "Department not found");
    }
    const departments = await tx.department.findMany({
      select: { id: true, name: true, status: true, managerId: true },
    });
    const nextName = input.name === undefined ? existing.name : assertDepartmentName(input.name);
    assertUniqueDepartmentName(nextName, departments, existing.id);

    let nextStatus = existing.status;
    let nextManagerId = input.managerId === undefined ? existing.managerId : input.managerId;
    let archivedAt = existing.archivedAt;

    if (input.status === "ARCHIVED") {
      const activeUserCount = await tx.user.count({
        where: { departmentId: existing.id, status: "ACTIVE" },
      });
      assertCanArchiveDepartment(existing, activeUserCount);
      nextStatus = "ARCHIVED";
      nextManagerId = null;
      archivedAt = new Date();
    } else if (input.status === "ACTIVE") {
      nextStatus = "ACTIVE";
      archivedAt = null;
    }

    if (nextStatus === "ARCHIVED" && nextManagerId) {
      throw new AppError("BUSINESS_RULE", "An archived department cannot have a head");
    }

    if (nextManagerId) {
      const head = await tx.user.findUnique({
        where: { id: nextManagerId },
        select: { id: true, email: true, role: true, status: true, departmentId: true, managerId: true },
      });
      if (!head) {
        throw new AppError("NOT_FOUND", "Department head not found");
      }
      assertActiveManagerHead(head, existing.id);
      assertHeadAvailable(nextManagerId, departments, existing.id);
    }

    const saved = await tx.department.update({
      where: { id: existing.id },
      data: {
        name: nextName,
        managerId: nextManagerId,
        status: nextStatus,
        archivedAt,
      },
      include: departmentInclude,
    });

    if (existing.name !== saved.name) {
      await writeAudit(tx, {
        actorId: actor.id,
        action: "DEPARTMENT_RENAMED",
        entityType: "Department",
        entityId: saved.id,
        before: { name: existing.name },
        after: { name: saved.name },
      });
    }
    if (existing.managerId !== saved.managerId) {
      await writeAudit(tx, {
        actorId: actor.id,
        action: "DEPARTMENT_HEAD_CHANGED",
        entityType: "Department",
        entityId: saved.id,
        before: { managerId: existing.managerId },
        after: { managerId: saved.managerId },
      });
    }
    if (existing.status !== saved.status) {
      await writeAudit(tx, {
        actorId: actor.id,
        action: saved.status === "ARCHIVED" ? "DEPARTMENT_ARCHIVED" : "DEPARTMENT_RESTORED",
        entityType: "Department",
        entityId: saved.id,
        before: { status: existing.status },
        after: { status: saved.status },
      });
    }
    return toDepartmentDto(saved);
  });
}

function toDepartmentDto(department: {
  id: string;
  name: string;
  status: "ACTIVE" | "ARCHIVED";
  manager: { id: string; name: string; email: string } | null;
}) {
  return {
    id: department.id,
    name: department.name,
    status: department.status,
    head: department.manager,
  };
}
