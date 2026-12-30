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
    throw new Error("Person KPI tests only use a local test database");
  }
  if (url.pathname === "/kpi_training" || url.pathname === "/") {
    url.pathname = "/kpi_training_test";
  }
  return url.toString();
}

describe("person KPIs", () => {
  if (!testUrl) {
    it.skip("DATABASE_URL_TEST is not set, so person KPI tests are skipped", () => {});
    return;
  }

  const prisma = new PrismaClient({ datasources: { db: { url: testUrl } } });
  const stamp = `pk-${Date.now()}`;

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it("backfills from department KPIs and exclusions, keeps old scores, and re-checks a correction", async () => {
    const { assignPersonKpi, endPersonKpi, updatePersonKpiTarget } = await import("@/server/services/personKpi.service");
    const { confirmResult } = await import("@/server/services/result.service");

    const sales = await prisma.department.create({ data: { name: `Sales ${stamp}` } });
    const adminUser = await prisma.user.create({
      data: { email: `admin-${stamp}@example.com`, name: "Admin", role: "ADMIN", status: "ACTIVE" },
    });
    const managerUser = await prisma.user.create({
      data: { email: `mgr-${stamp}@example.com`, name: "Manager", role: "MANAGER", status: "ACTIVE", departmentId: sales.id },
    });
    const otherManager = await prisma.user.create({
      data: { email: `mgr2-${stamp}@example.com`, name: "Other", role: "MANAGER", status: "ACTIVE", departmentId: sales.id },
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
    const excludedUser = await prisma.user.create({
      data: {
        email: `ex-${stamp}@example.com`,
        name: "Excluded",
        role: "EMPLOYEE",
        status: "INACTIVE",
        departmentId: sales.id,
        managerId: managerUser.id,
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
    await prisma.kpiExclusion.create({ data: { kpiId: kpi.id, userId: excludedUser.id } });
    await prisma.$executeRaw`
      INSERT INTO "KpiAssignment" ("id", "kpiId", "userId", "personalTarget", "status", "createdAt", "updatedAt")
      SELECT 'bf' || md5(k."id" || ':' || u."id"), k."id", u."id", k."target", 'ACTIVE', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
      FROM "User" u
      INNER JOIN "Kpi" k ON k."departmentId" = u."departmentId" AND k."status" = 'ACTIVE'
      WHERE u."role" <> 'ADMIN' AND u."departmentId" = ${sales.id}
        AND NOT EXISTS (SELECT 1 FROM "KpiExclusion" e WHERE e."kpiId" = k."id" AND e."userId" = u."id")
        AND NOT EXISTS (SELECT 1 FROM "KpiAssignment" a WHERE a."kpiId" = k."id" AND a."userId" = u."id")
    `;
    expect(await prisma.kpiAssignment.count({ where: { kpiId: kpi.id, userId: employeeUser.id, status: "ACTIVE" } })).toBe(1);
    expect(await prisma.kpiAssignment.count({ where: { kpiId: kpi.id, userId: excludedUser.id } })).toBe(0);
    expect(await prisma.kpiAssignment.count({ where: { kpiId: kpi.id, userId: managerUser.id } })).toBe(1);

    const admin = { id: adminUser.id, role: "ADMIN" as const, departmentId: null };
    const manager = { id: managerUser.id, role: "MANAGER" as const, departmentId: sales.id };
    const outsider = { id: otherManager.id, role: "MANAGER" as const, departmentId: sales.id };
    const employee = { id: employeeUser.id, role: "EMPLOYEE" as const, departmentId: sales.id };

    await expect(assignPersonKpi(employee, employeeUser.id, { kpiId: kpi.id })).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(assignPersonKpi(outsider, employeeUser.id, { kpiId: kpi.id })).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(assignPersonKpi(manager, managerUser.id, { kpiId: kpi.id })).rejects.toMatchObject({ code: "FORBIDDEN" });

    const course = await prisma.course.create({
      data: { courseCode: `PK-${stamp}`, title: "Calls recovery", category: "Sales", status: "PUBLISHED", skillTags: ["calls"] },
    });
    await prisma.kpiCourseMapping.create({ data: { kpiId: kpi.id, courseId: course.id } });

    const confirmed = await confirmResult(manager, {
      userId: employeeUser.id,
      kpiId: kpi.id,
      cycleKey: "2026-11",
      value: 40,
    });
    expect(confirmed.achievementPct).toBe(40);
    expect(await prisma.assignment.count({ where: { userId: employeeUser.id, courseId: course.id, source: "KPI_AUTO" } })).toBe(1);

    await updatePersonKpiTarget(manager, employeeUser.id, kpi.id, 80);
    const stored = await prisma.kpiScore.findUniqueOrThrow({ where: { id: confirmed.id } });
    expect(Number(stored.targetAtTime)).toBe(100);
    expect(Number(stored.achievementPct)).toBe(40);

    await expect(
      confirmResult(manager, { userId: employeeUser.id, kpiId: kpi.id, cycleKey: "2026-11", value: 120 }),
    ).rejects.toMatchObject({ code: "VALIDATION_ERROR" });

    const corrected = await confirmResult(manager, {
      userId: employeeUser.id,
      kpiId: kpi.id,
      cycleKey: "2026-11",
      value: 120,
      reason: "Recounted",
    });
    expect(corrected.achievementPct).toBe(120);
    const auto = await prisma.assignment.findFirstOrThrow({
      where: { userId: employeeUser.id, triggeringScoreId: confirmed.id, source: "KPI_AUTO" },
    });
    expect(auto.status).toBe("REMOVED");

    await endPersonKpi(admin, employeeUser.id, kpi.id);
    expect(await prisma.kpiScore.count({ where: { id: confirmed.id } })).toBe(1);
    expect((await prisma.kpiAssignment.findUniqueOrThrow({ where: { kpiId_userId: { kpiId: kpi.id, userId: employeeUser.id } } })).status).toBe(
      "ENDED",
    );
  });

  it("assigns a lower-is-better miss and matches the library when no link exists", async () => {
    const { confirmResult } = await import("@/server/services/result.service");
    const sales = await prisma.department.create({ data: { name: `Support ${stamp}` } });
    const adminUser = await prisma.user.create({
      data: { email: `admin2-${stamp}@example.com`, name: "Admin", role: "ADMIN", status: "ACTIVE" },
    });
    const employeeUser = await prisma.user.create({
      data: { email: `emp2-${stamp}@example.com`, name: "Emp", role: "EMPLOYEE", status: "ACTIVE", departmentId: sales.id },
    });
    const kpi = await prisma.kpi.create({
      data: {
        departmentId: sales.id,
        name: `Handle time ${stamp}`,
        description: "Average handle time",
        unit: "min",
        direction: "LOWER_IS_BETTER",
        target: new Prisma.Decimal(4),
        thresholdPct: 80,
        frequency: "MONTHLY",
      },
    });
    await prisma.kpiAssignment.create({ data: { kpiId: kpi.id, userId: employeeUser.id, personalTarget: 4 } });
    const course = await prisma.course.create({
      data: {
        courseCode: `HT-${stamp}`,
        title: `Handle time clinic ${stamp}`,
        category: "Support",
        skillTags: ["handle"],
        status: "PUBLISHED",
      },
    });
    const admin = { id: adminUser.id, role: "ADMIN" as const, departmentId: null };
    const missed = await confirmResult(admin, {
      userId: employeeUser.id,
      kpiId: kpi.id,
      cycleKey: "2026-11",
      value: 8,
    });
    expect(missed.achievementPct).toBe(50);
    expect(await prisma.assignment.count({ where: { userId: employeeUser.id, courseId: course.id } })).toBe(1);

    const met = await confirmResult(admin, {
      userId: employeeUser.id,
      kpiId: kpi.id,
      cycleKey: "2026-10",
      value: 4,
    });
    expect(met.achievementPct).toBe(100);
  });
});
