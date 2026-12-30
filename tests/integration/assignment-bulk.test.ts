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
    throw new Error("Assignment tests only use a local test database");
  }
  if (url.pathname === "/kpi_training" || url.pathname === "/") {
    url.pathname = "/kpi_training_test";
  }
  return url.toString();
}

describe("bulk assignment and department scope", () => {
  if (!testUrl) {
    it.skip("DATABASE_URL_TEST is not set, so assignment tests are skipped", () => {});
    return;
  }

  const prisma = new PrismaClient({ datasources: { db: { url: testUrl } } });
  const stamp = `assign-${Date.now()}`;

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it("covers admin targets, manager department scope, duplicates, and inactive users", async () => {
    const { assignTraining, listAssignments } = await import("@/server/services/assignment.service");
    const { createCourse, addCourseContent, saveCourseAssessment, updateCourse } = await import(
      "@/server/services/course.service"
    );

    const sales = await prisma.department.create({ data: { name: `Sales ${stamp}` } });
    const engineering = await prisma.department.create({ data: { name: `Eng ${stamp}` } });
    const adminUser = await prisma.user.create({
      data: { email: `admin-${stamp}@example.com`, name: "Admin", role: "ADMIN", status: "ACTIVE" },
    });
    const salesManager = await prisma.user.create({
      data: {
        email: `sales-mgr-${stamp}@example.com`,
        name: "Sales Manager",
        role: "MANAGER",
        status: "ACTIVE",
        departmentId: sales.id,
      },
    });
    const engManager = await prisma.user.create({
      data: {
        email: `eng-mgr-${stamp}@example.com`,
        name: "Eng Manager",
        role: "MANAGER",
        status: "ACTIVE",
        departmentId: engineering.id,
      },
    });
    const salesEmployee = await prisma.user.create({
      data: {
        email: `sales-emp-${stamp}@example.com`,
        name: "Sales Employee",
        role: "EMPLOYEE",
        status: "ACTIVE",
        departmentId: sales.id,
        managerId: salesManager.id,
      },
    });
    const otherSales = await prisma.user.create({
      data: {
        email: `sales-other-${stamp}@example.com`,
        name: "Other Sales",
        role: "EMPLOYEE",
        status: "ACTIVE",
        departmentId: sales.id,
        managerId: engManager.id,
      },
    });
    const inactive = await prisma.user.create({
      data: {
        email: `inactive-${stamp}@example.com`,
        name: "Inactive",
        role: "EMPLOYEE",
        status: "INACTIVE",
        departmentId: sales.id,
        managerId: salesManager.id,
      },
    });
    const engEmployee = await prisma.user.create({
      data: {
        email: `eng-emp-${stamp}@example.com`,
        name: "Eng Employee",
        role: "EMPLOYEE",
        status: "ACTIVE",
        departmentId: engineering.id,
        managerId: engManager.id,
      },
    });

    const admin = { id: adminUser.id, role: "ADMIN" as const, departmentId: null };
    const manager = { id: salesManager.id, role: "MANAGER" as const, departmentId: sales.id };

    const course = await createCourse(admin, {
      courseCode: `BLK-${stamp}`,
      title: `Bulk ${stamp}`,
      category: "Sales",
    });
    await addCourseContent(admin, course.id, {
      type: "LINK",
      title: "Notes",
      url: "https://example.com/notes",
    });
    await saveCourseAssessment(admin, course.id, { type: "SUBMISSION", maxAttempts: 3 });
    await updateCourse(admin, course.id, { status: "PUBLISHED" });

    const employees = await assignTraining(admin, { target: "ALL_EMPLOYEES", courseId: course.id });
    expect(employees.assigned).toBeGreaterThanOrEqual(3);
    const employeeRows = await prisma.assignment.findMany({
      where: { courseId: course.id, userId: { in: [salesEmployee.id, otherSales.id, engEmployee.id, inactive.id, salesManager.id] } },
    });
    expect(employeeRows.map((row) => row.userId).sort()).toEqual(
      [salesEmployee.id, otherSales.id, engEmployee.id].sort(),
    );

    const managers = await assignTraining(admin, { target: "ALL_MANAGERS", courseId: course.id });
    expect(managers.assigned).toBeGreaterThanOrEqual(2);
    const managerRows = await prisma.assignment.findMany({
      where: { courseId: course.id, userId: { in: [salesManager.id, engManager.id, adminUser.id] } },
    });
    expect(managerRows.map((row) => row.userId).sort()).toEqual([engManager.id, salesManager.id].sort());

    const individuals = await assignTraining(admin, {
      target: "INDIVIDUALS",
      userIds: [adminUser.id, salesEmployee.id],
      courseId: course.id,
    });
    expect(individuals.assigned).toBe(1);
    expect(individuals.skipped).toBe(1);

    await expect(
      assignTraining(admin, { target: "INDIVIDUALS", userIds: [inactive.id], courseId: course.id }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });

    const again = await assignTraining(admin, {
      target: "INDIVIDUALS",
      userIds: [salesEmployee.id, otherSales.id, engEmployee.id],
      courseId: course.id,
    });
    expect(again.assigned).toBe(0);
    expect(again.skipped).toBe(3);

    const bulkAudit = await prisma.auditLog.findFirst({
      where: { action: "ASSIGNMENT_BULK_CREATED", entityId: course.id },
    });
    expect(bulkAudit).not.toBeNull();

    await expect(
      assignTraining(manager, { userId: engEmployee.id, courseId: course.id }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(
      assignTraining(manager, { target: "ALL_EMPLOYEES", courseId: course.id }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });

    await expect(
      assignTraining(manager, { userId: salesManager.id, courseId: course.id }),
    ).rejects.toMatchObject({ code: "CONFLICT" });
    await expect(
      assignTraining(manager, { userId: otherSales.id, courseId: course.id }),
    ).rejects.toMatchObject({ code: "CONFLICT" });
    const skippedSelf = await assignTraining(manager, {
      target: "INDIVIDUALS",
      userIds: [salesManager.id],
      courseId: course.id,
    });
    expect(skippedSelf.assigned).toBe(0);
    expect(skippedSelf.skipped).toBe(1);

    const listed = await listAssignments(manager, {});
    const listedUsers = new Set(listed.filter((row) => row.course.id === course.id).map((row) => row.user.id));
    expect(listedUsers.has(salesEmployee.id)).toBe(true);
    expect(listedUsers.has(otherSales.id)).toBe(true);
    expect(listedUsers.has(salesManager.id)).toBe(true);
    expect(listedUsers.has(engEmployee.id)).toBe(false);
  }, 30000);
});
