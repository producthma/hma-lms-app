import { Prisma, PrismaClient } from "@prisma/client";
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
    throw new Error("KPI admin tests only use a local test database");
  }
  if (url.pathname === "/kpi_training" || url.pathname === "/") {
    url.pathname = "/kpi_training_test";
  }
  return url.toString();
}

describe("in-app KPI writes", () => {
  if (!testUrl) {
    it.skip("DATABASE_URL_TEST is not set, so KPI writes are skipped", () => {});
    return;
  }

  const prisma = new PrismaClient({ datasources: { db: { url: testUrl } } });
  const stamp = `kpi-${Date.now()}`;

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it("lets managers edit their department, keeps score snapshots, and archives instead of deleting", async () => {
    const {
      createKpi,
      excludeFromKpi,
      linkKpiCourse,
      removeKpiExclusion,
      unlinkKpiCourse,
      updateKpi,
    } = await import("@/server/services/kpi.service");

    const sales = await prisma.department.create({ data: { name: `Sales ${stamp}` } });
    const engineering = await prisma.department.create({ data: { name: `Engineering ${stamp}` } });
    const adminUser = await prisma.user.create({
      data: { email: `admin-${stamp}@example.com`, name: "Admin", role: "ADMIN", status: "ACTIVE" },
    });
    const managerUser = await prisma.user.create({
      data: {
        email: `mgr-${stamp}@example.com`,
        name: "Manager",
        role: "MANAGER",
        status: "ACTIVE",
        departmentId: sales.id,
      },
    });
    const employeeUser = await prisma.user.create({
      data: {
        email: `emp-${stamp}@example.com`,
        name: "Employee",
        role: "EMPLOYEE",
        status: "ACTIVE",
        departmentId: sales.id,
        managerId: managerUser.id,
      },
    });
    const course = await prisma.course.create({
      data: {
        courseCode: `CS-${stamp}`,
        title: "Course",
        category: "Sales",
        status: "PUBLISHED",
      },
    });
    const draftCourse = await prisma.course.create({
      data: {
        courseCode: `DR-${stamp}`,
        title: "Draft course",
        category: "Sales",
        status: "DRAFT",
      },
    });
    const engineeringManager = await prisma.user.create({
      data: {
        email: `eng-mgr-${stamp}@example.com`,
        name: "Engineering Manager",
        role: "MANAGER",
        status: "ACTIVE",
        departmentId: engineering.id,
      },
    });

    const admin = { id: adminUser.id, role: "ADMIN" as const, departmentId: null };
    const manager = { id: managerUser.id, role: "MANAGER" as const, departmentId: sales.id };
    const employee = { id: employeeUser.id, role: "EMPLOYEE" as const, departmentId: sales.id };

    await expect(
      createKpi(employee, {
        departmentId: sales.id,
        name: "Denied",
        unit: "%",
        direction: "HIGHER_IS_BETTER",
        target: 100,
        thresholdPct: 80,
        frequency: "MONTHLY",
      }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });

    await expect(
      createKpi(manager, {
        departmentId: engineering.id,
        name: "Other department",
        unit: "%",
        direction: "HIGHER_IS_BETTER",
        target: 100,
        thresholdPct: 80,
        frequency: "MONTHLY",
      }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });

    const created = await createKpi(manager, {
      name: `Calls ${stamp}`,
      unit: "count",
      direction: "HIGHER_IS_BETTER",
      target: 100,
      thresholdPct: 80,
      frequency: "MONTHLY",
    });
    expect(created.departmentId).toBe(sales.id);

    const score = await prisma.kpiScore.create({
      data: {
        kpiId: created.id,
        userId: employeeUser.id,
        departmentId: sales.id,
        cycleKey: "2026-11",
        cycleStart: new Date("2026-11-01T00:00:00.000Z"),
        cycleEnd: new Date("2026-11-30T00:00:00.000Z"),
        value: new Prisma.Decimal(90),
        targetAtTime: new Prisma.Decimal(100),
        thresholdAtTime: 80,
        directionAtTime: "HIGHER_IS_BETTER",
        achievementPct: new Prisma.Decimal(90),
        status: "AT_RISK",
      },
    });

    const updated = await updateKpi(manager, created.id, { target: 120, thresholdPct: 70 });
    expect(updated.id).toBe(created.id);
    expect(updated.target).toBe(120);
    const unchanged = await prisma.kpiScore.findUniqueOrThrow({ where: { id: score.id } });
    expect(Number(unchanged.targetAtTime)).toBe(100);
    expect(unchanged.thresholdAtTime).toBe(80);

    await expect(updateKpi(manager, created.id, { direction: "LOWER_IS_BETTER" })).rejects.toMatchObject({
      code: "BUSINESS_RULE",
    });
    await expect(updateKpi(manager, created.id, { frequency: "QUARTERLY" })).rejects.toMatchObject({
      code: "BUSINESS_RULE",
    });

    const outsider = {
      id: engineeringManager.id,
      role: "MANAGER" as const,
      departmentId: engineering.id,
    };
    await expect(linkKpiCourse(employee, created.id, { courseId: course.id })).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
    await expect(linkKpiCourse(outsider, created.id, { courseId: course.id })).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
    await expect(linkKpiCourse(manager, created.id, { courseId: draftCourse.id })).rejects.toMatchObject({
      code: "BUSINESS_RULE",
    });
    await prisma.kpiAssignment.create({
      data: { kpiId: created.id, userId: employeeUser.id, personalTarget: 100 },
    });
    const linked = await linkKpiCourse(manager, created.id, { courseId: course.id });
    expect(linked.affectedCount).toBe(1);
    await expect(linkKpiCourse(manager, created.id, { courseId: course.id })).rejects.toMatchObject({
      code: "CONFLICT",
    });
    await expect(unlinkKpiCourse(outsider, created.id, course.id)).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
    await expect(unlinkKpiCourse(employee, created.id, course.id)).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
    await expect(excludeFromKpi(manager, created.id, { userId: employeeUser.id, reason: "Leave" })).rejects.toMatchObject({
      code: "BUSINESS_RULE",
    });
    await expect(removeKpiExclusion(manager, created.id, employeeUser.id)).rejects.toMatchObject({
      code: "BUSINESS_RULE",
    });
    const unlinked = await unlinkKpiCourse(manager, created.id, course.id);
    expect(unlinked.affectedCount).toBe(1);
    await linkKpiCourse(admin, created.id, { courseId: course.id });
    await unlinkKpiCourse(admin, created.id, course.id);

    const archived = await updateKpi(admin, created.id, { status: "ARCHIVED" });
    expect(archived.id).toBe(created.id);
    expect(archived.status).toBe("ARCHIVED");
    expect(await prisma.kpiScore.count({ where: { kpiId: created.id } })).toBe(1);

    const audits = await prisma.auditLog.findMany({
      where: { entityId: created.id },
      select: { action: true, actorId: true },
    });
    expect(audits.some((row) => row.action === "KPI_CREATED" && row.actorId === managerUser.id)).toBe(true);
    expect(audits.some((row) => row.action === "KPI_ARCHIVED" && row.actorId === adminUser.id)).toBe(true);
  });
});
