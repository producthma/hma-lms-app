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
    throw new Error("KPI target tests only use a local test database");
  }
  if (url.pathname === "/kpi_training" || url.pathname === "/") {
    url.pathname = "/kpi_training_test";
  }
  return url.toString();
}

describe("KPI personal target edits", () => {
  if (!testUrl) {
    it.skip("DATABASE_URL_TEST is not set, so KPI target tests are skipped", () => {});
    return;
  }

  const prisma = new PrismaClient({ datasources: { db: { url: testUrl } } });
  const stamp = `kt-${Date.now()}`;

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it("enforces personal-target permissions, bulk counts, and audit events without rewriting scores", async () => {
    const { bulkUpdateKpiPersonalTargets, updatePersonKpiTarget } = await import(
      "@/server/services/personKpi.service"
    );
    const { confirmResult } = await import("@/server/services/result.service");

    const sales = await prisma.department.create({ data: { name: `Sales ${stamp}` } });
    const engineering = await prisma.department.create({ data: { name: `Eng ${stamp}` } });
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
    const otherManager = await prisma.user.create({
      data: {
        email: `mgr2-${stamp}@example.com`,
        name: "Other manager",
        role: "MANAGER",
        status: "ACTIVE",
        departmentId: sales.id,
      },
    });
    const outsiderManager = await prisma.user.create({
      data: {
        email: `mgr3-${stamp}@example.com`,
        name: "Eng manager",
        role: "MANAGER",
        status: "ACTIVE",
        departmentId: engineering.id,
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
    const teammate = await prisma.user.create({
      data: {
        email: `emp2-${stamp}@example.com`,
        name: "Teammate",
        role: "EMPLOYEE",
        status: "ACTIVE",
        departmentId: sales.id,
        managerId: managerUser.id,
      },
    });
    const otherReport = await prisma.user.create({
      data: {
        email: `emp3-${stamp}@example.com`,
        name: "Other report",
        role: "EMPLOYEE",
        status: "ACTIVE",
        departmentId: sales.id,
        managerId: otherManager.id,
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
    const employeeAssignment = await prisma.kpiAssignment.create({
      data: { kpiId: kpi.id, userId: employeeUser.id, personalTarget: 100 },
    });
    const teammateAssignment = await prisma.kpiAssignment.create({
      data: { kpiId: kpi.id, userId: teammate.id, personalTarget: 90 },
    });
    const otherAssignment = await prisma.kpiAssignment.create({
      data: { kpiId: kpi.id, userId: otherReport.id, personalTarget: 80 },
    });

    const admin = { id: adminUser.id, role: "ADMIN" as const, departmentId: null };
    const manager = { id: managerUser.id, role: "MANAGER" as const, departmentId: sales.id };
    const otherTeam = { id: otherManager.id, role: "MANAGER" as const, departmentId: sales.id };
    const outsider = { id: outsiderManager.id, role: "MANAGER" as const, departmentId: engineering.id };
    const employee = { id: employeeUser.id, role: "EMPLOYEE" as const, departmentId: sales.id };

    const confirmed = await confirmResult(admin, {
      userId: employeeUser.id,
      kpiId: kpi.id,
      cycleKey: "2026-11",
      value: 40,
    });

    await expect(updatePersonKpiTarget(employee, employeeUser.id, kpi.id, 70)).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
    await expect(updatePersonKpiTarget(otherTeam, employeeUser.id, kpi.id, 70)).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
    await expect(updatePersonKpiTarget(outsider, employeeUser.id, kpi.id, 70)).rejects.toMatchObject({
      code: "FORBIDDEN",
    });

    await updatePersonKpiTarget(manager, employeeUser.id, kpi.id, 75);
    expect(
      Number(
        (await prisma.kpiAssignment.findUniqueOrThrow({ where: { id: employeeAssignment.id } })).personalTarget,
      ),
    ).toBe(75);
    const managerAudit = await prisma.auditLog.findFirst({
      where: { action: "KPI_PERSON_TARGET_UPDATED", entityId: employeeAssignment.id, actorId: managerUser.id },
      orderBy: { createdAt: "desc" },
    });
    expect(managerAudit?.before).toMatchObject({ personalTarget: 100 });
    expect(managerAudit?.after).toMatchObject({ personalTarget: 75 });

    await updatePersonKpiTarget(admin, otherReport.id, kpi.id, 85);
    expect(
      Number((await prisma.kpiAssignment.findUniqueOrThrow({ where: { id: otherAssignment.id } })).personalTarget),
    ).toBe(85);

    await expect(bulkUpdateKpiPersonalTargets(employee, kpi.id, 60)).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(bulkUpdateKpiPersonalTargets(outsider, kpi.id, 60)).rejects.toMatchObject({ code: "FORBIDDEN" });

    const managerBulk = await bulkUpdateKpiPersonalTargets(manager, kpi.id, 60);
    expect(managerBulk.changed).toBe(2);
    expect(
      Number(
        (await prisma.kpiAssignment.findUniqueOrThrow({ where: { id: employeeAssignment.id } })).personalTarget,
      ),
    ).toBe(60);
    expect(
      Number(
        (await prisma.kpiAssignment.findUniqueOrThrow({ where: { id: teammateAssignment.id } })).personalTarget,
      ),
    ).toBe(60);
    expect(
      Number((await prisma.kpiAssignment.findUniqueOrThrow({ where: { id: otherAssignment.id } })).personalTarget),
    ).toBe(85);

    const adminBulk = await bulkUpdateKpiPersonalTargets(admin, kpi.id, 50);
    expect(adminBulk.changed).toBe(3);
    expect(
      Number((await prisma.kpiAssignment.findUniqueOrThrow({ where: { id: otherAssignment.id } })).personalTarget),
    ).toBe(50);

    const bulkAudits = await prisma.auditLog.findMany({
      where: {
        action: "KPI_PERSON_TARGET_UPDATED",
        actorId: adminUser.id,
        entityId: { in: [employeeAssignment.id, teammateAssignment.id, otherAssignment.id] },
      },
    });
    const toFifty = bulkAudits.filter((row) => (row.after as { personalTarget: number }).personalTarget === 50);
    expect(toFifty).toHaveLength(3);
    expect(toFifty.map((row) => (row.before as { personalTarget: number }).personalTarget).sort()).toEqual([60, 60, 85]);

    const stored = await prisma.kpiScore.findUniqueOrThrow({ where: { id: confirmed.id } });
    expect(Number(stored.targetAtTime)).toBe(100);
    expect(Number(stored.achievementPct)).toBe(40);

    const unchanged = await bulkUpdateKpiPersonalTargets(admin, kpi.id, 50);
    expect(unchanged.changed).toBe(0);
  });
});
