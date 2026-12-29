import { PrismaClient } from "@prisma/client";
import { afterAll, describe, expect, it } from "vitest";

const testUrl = dedicatedTestUrl();
if (testUrl) {
  process.env.DATABASE_URL = testUrl;
}

function dedicatedTestUrl(): string {
  const raw = process.env.DATABASE_URL_TEST?.trim() ?? "";
  if (!raw) {
    return "";
  }
  const url = new URL(raw);
  if (url.hostname !== "localhost" && url.hostname !== "127.0.0.1") {
    throw new Error("Org admin tests only use a local test database");
  }
  if (url.pathname === "/kpi_training" || url.pathname === "/") {
    url.pathname = "/kpi_training_test";
  }
  return url.toString();
}

describe("admin department and user writes", () => {
  if (!testUrl) {
    it.skip("DATABASE_URL_TEST is not set, so org admin writes are skipped", () => {});
    return;
  }

  const prisma = new PrismaClient({ datasources: { db: { url: testUrl } } });
  const stamp = `org-${Date.now()}`;

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it("creates and edits departments and users, audits the admin, and keeps history on deactivate", async () => {
    const { createDepartment, updateDepartment } = await import("@/server/services/department.service");
    const { createUser, deactivateUser, reactivateUser, updateUser } = await import("@/server/services/user.service");

    const admin = await prisma.user.create({
      data: { email: `admin-${stamp}@example.com`, name: "Admin", role: "ADMIN", status: "ACTIVE" },
    });
    const actor = { id: admin.id, role: "ADMIN" as const, departmentId: null };
    const employeeActor = { id: "nope", role: "EMPLOYEE" as const, departmentId: null };

    await expect(createDepartment(employeeActor, { name: `Denied ${stamp}` })).rejects.toMatchObject({
      code: "FORBIDDEN",
    });

    const department = await createDepartment(actor, { name: `Sales ${stamp}` });
    expect(department.id).toBeTruthy();
    const renamed = await updateDepartment(actor, department.id, { name: `Sales renamed ${stamp}` });
    expect(renamed.id).toBe(department.id);
    expect(renamed.name).toBe(`Sales renamed ${stamp}`);

    const manager = await createUser(actor, {
      name: "Manager",
      email: `Mgr-${stamp}@example.com`,
      role: "MANAGER",
      departmentId: department.id,
      managerId: null,
      jobTitle: "Lead",
      employeeCode: `M-${stamp}`,
    });
    expect(manager.hasPassword).toBe(false);
    expect(manager.welcomeSentAt).toBeNull();
    expect(manager.email).toBe(`mgr-${stamp}@example.com`);

    const headed = await updateDepartment(actor, department.id, { managerId: manager.id });
    expect(headed.head?.id).toBe(manager.id);

    const employee = await createUser(actor, {
      name: "Employee",
      email: `emp-${stamp}@example.com`,
      role: "EMPLOYEE",
      departmentId: department.id,
      managerId: manager.id,
      jobTitle: "Rep",
      employeeCode: `E-${stamp}`,
    });

    await expect(
      createUser(actor, {
        name: "Bad admin",
        email: `bad-admin-${stamp}@example.com`,
        role: "ADMIN",
        departmentId: department.id,
      }),
    ).rejects.toMatchObject({ code: "BUSINESS_RULE" });

    const course = await prisma.course.create({
      data: {
        courseCode: `C-${stamp}`,
        title: "Course",
        category: "General",
        status: "PUBLISHED",
      },
    });
    const assignment = await prisma.assignment.create({
      data: {
        userId: employee.id,
        courseId: course.id,
        source: "MANAGER",
        status: "ASSIGNED",
        mandatory: true,
      },
    });

    await expect(deactivateUser(actor, manager.id)).rejects.toMatchObject({ code: "BUSINESS_RULE" });
    const deactivated = await deactivateUser(actor, employee.id);
    expect(deactivated.status).toBe("INACTIVE");
    const cancelled = await prisma.assignment.findUnique({ where: { id: assignment.id } });
    expect(cancelled?.status).toBe("CANCELLED");
    const kept = await prisma.user.findUnique({ where: { id: employee.id } });
    expect(kept?.email).toBe(`emp-${stamp}@example.com`);

    const reactivated = await reactivateUser(actor, employee.id);
    expect(reactivated.status).toBe("ACTIVE");
    const stillCancelled = await prisma.assignment.findUnique({ where: { id: assignment.id } });
    expect(stillCancelled?.status).toBe("CANCELLED");

    const moved = await updateUser(actor, employee.id, {
      email: `emp-new-${stamp}@example.com`,
      jobTitle: "Senior",
    });
    expect(moved.id).toBe(employee.id);
    expect(moved.email).toBe(`emp-new-${stamp}@example.com`);

    const activeAdmins = await prisma.user.count({ where: { role: "ADMIN", status: "ACTIVE" } });
    if (activeAdmins === 1) {
      await expect(updateUser(actor, admin.id, { role: "EMPLOYEE", departmentId: department.id, managerId: manager.id })).rejects.toMatchObject({
        code: "BUSINESS_RULE",
      });
    }

    const audits = await prisma.auditLog.findMany({
      where: { actorId: admin.id, entityId: { in: [department.id, manager.id, employee.id] } },
    });
    expect(audits.some((row) => row.action === "DEPARTMENT_CREATED")).toBe(true);
    expect(audits.some((row) => row.action === "DEPARTMENT_RENAMED")).toBe(true);
    expect(audits.some((row) => row.action === "USER_CREATED")).toBe(true);
    expect(audits.some((row) => row.action === "USER_DEACTIVATED")).toBe(true);
    expect(audits.some((row) => row.action === "USER_EMAIL_CHANGED")).toBe(true);
    expect(audits.every((row) => row.actorId === admin.id)).toBe(true);

    await updateDepartment(actor, department.id, { managerId: null });
    await deactivateUser(actor, employee.id);
    await deactivateUser(actor, manager.id);
    const archived = await updateDepartment(actor, department.id, { status: "ARCHIVED" });
    expect(archived.status).toBe("ARCHIVED");
    expect(archived.id).toBe(department.id);
  });
});
