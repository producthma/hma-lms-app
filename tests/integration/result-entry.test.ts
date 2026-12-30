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
    throw new Error("Result entry tests only use a local test database");
  }
  if (url.pathname === "/kpi_training" || url.pathname === "/") {
    url.pathname = "/kpi_training_test";
  }
  return url.toString();
}

describe("in-app KPI results", () => {
  if (!testUrl) {
    it.skip("DATABASE_URL_TEST is not set, so result entry is skipped", () => {});
    return;
  }

  const prisma = new PrismaClient({ datasources: { db: { url: testUrl } } });
  const stamp = `result-${Date.now()}`;

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it("keeps drafts unscored, confirms with the scoring path, and corrects without changing the score id", async () => {
    const { confirmResult, saveResultDraft, saveResultGrid } = await import("@/server/services/result.service");

    const sales = await prisma.department.create({ data: { name: `Sales ${stamp}` } });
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
    const otherEmployee = await prisma.user.create({
      data: {
        email: `other-${stamp}@example.com`,
        name: "Other",
        role: "EMPLOYEE",
        status: "ACTIVE",
        departmentId: sales.id,
      },
    });
    const kpi = await prisma.kpi.create({
      data: {
        departmentId: sales.id,
        name: `Calls ${stamp}`,
        unit: "count",
        direction: "HIGHER_IS_BETTER",
        target: new Prisma.Decimal(100),
        thresholdPct: 80,
        frequency: "MONTHLY",
        status: "ACTIVE",
      },
    });
    const course = await prisma.course.create({
      data: {
        courseCode: `RC-${stamp}`,
        title: "Recovery",
        category: "Sales",
        status: "PUBLISHED",
      },
    });
    await prisma.kpiCourseMapping.create({ data: { kpiId: kpi.id, courseId: course.id } });
    await prisma.kpiAssignment.create({
      data: { kpiId: kpi.id, userId: employeeUser.id, personalTarget: 100 },
    });

    const admin = { id: adminUser.id, role: "ADMIN" as const, departmentId: null };
    const manager = { id: managerUser.id, role: "MANAGER" as const, departmentId: sales.id };
    const employee = { id: employeeUser.id, role: "EMPLOYEE" as const, departmentId: sales.id };
    const cycleKey = "2026-11";

    await expect(
      saveResultDraft(employee, { userId: employeeUser.id, kpiId: kpi.id, cycleKey, value: 40 }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(
      saveResultDraft(manager, { userId: otherEmployee.id, kpiId: kpi.id, cycleKey, value: 40 }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });

    const draft = await saveResultDraft(manager, {
      userId: employeeUser.id,
      kpiId: kpi.id,
      cycleKey,
      value: 40,
    });
    expect(draft.confirmed).toBe(false);
    expect(await prisma.kpiScore.count({ where: { kpiId: kpi.id, userId: employeeUser.id } })).toBe(0);
    expect(await prisma.assignment.count({ where: { userId: employeeUser.id, courseId: course.id } })).toBe(0);

    const confirmed = await confirmResult(manager, {
      userId: employeeUser.id,
      kpiId: kpi.id,
      cycleKey,
      value: 40,
    });
    expect(confirmed.id).toBeTruthy();
    expect(confirmed.achievementPct).toBe(40);
    expect(confirmed.status).toBe("CRITICAL");
    expect(await prisma.kpiResultDraft.count({ where: { kpiId: kpi.id, userId: employeeUser.id } })).toBe(0);
    const assignmentCount = await prisma.assignment.count({
      where: { userId: employeeUser.id, courseId: course.id },
    });

    const corrected = await confirmResult(admin, {
      userId: employeeUser.id,
      kpiId: kpi.id,
      cycleKey,
      value: 90,
      reason: "Recounted calls",
    });
    expect(corrected.id).toBe(confirmed.id);
    expect(corrected.achievementPct).toBe(90);
    expect(corrected.status).toBe("AT_RISK");
    const stored = await prisma.kpiScore.findUniqueOrThrow({ where: { id: confirmed.id } });
    expect(Number(stored.targetAtTime)).toBe(100);
    expect(stored.thresholdAtTime).toBe(80);
    expect(await prisma.assignment.count({ where: { userId: employeeUser.id, courseId: course.id } })).toBe(
      assignmentCount,
    );

    await saveResultGrid(manager, {
      departmentId: sales.id,
      cycleKey,
      confirm: false,
      entries: [{ userId: employeeUser.id, kpiId: kpi.id, cycleKey, value: 90 }],
    }).catch(() => undefined);

    const audits = await prisma.auditLog.findMany({
      where: { entityId: { in: [confirmed.id, draft.id] } },
      select: { action: true, actorId: true },
    });
    expect(audits.some((row) => row.action === "RESULT_DRAFT_SAVED" && row.actorId === managerUser.id)).toBe(true);
    expect(audits.some((row) => row.action === "SCORE_RECORDED" && row.actorId === managerUser.id)).toBe(true);
    expect(audits.some((row) => row.action === "SCORE_CORRECTED" && row.actorId === adminUser.id)).toBe(true);
    expect(
      await prisma.notification.count({
        where: { userId: employeeUser.id, type: "KPI_SCORE_RECORDED" },
      }),
    ).toBeGreaterThan(0);
  });
});
