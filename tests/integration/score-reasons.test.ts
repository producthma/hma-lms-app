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
    throw new Error("Score reason tests only use a local test database");
  }
  if (url.pathname === "/kpi_training" || url.pathname === "/") {
    url.pathname = "/kpi_training_test";
  }
  return url.toString();
}

describe("confirmed score reasons", () => {
  if (!testUrl) {
    it.skip("DATABASE_URL_TEST is not set, so score reason tests are skipped", () => {});
    return;
  }

  const prisma = new PrismaClient({ datasources: { db: { url: testUrl } } });
  const stamp = `reason-${Date.now()}`;

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it("saves a confirmed reason for the employee and hides drafts and other people's reasons", async () => {
    const { confirmResult, saveResultDraft, saveScoreReason } = await import("@/server/services/result.service");
    const { scoreHistory, listScores } = await import("@/server/services/score.service");
    const { employeeDashboard } = await import("@/server/services/dashboard.service");
    const { listMyKpis } = await import("@/server/services/kpi.service");
    const { getPersonKpiBoard } = await import("@/server/services/personKpi.service");

    const sales = await prisma.department.create({ data: { name: `Sales ${stamp}` } });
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
    await prisma.kpiAssignment.create({
      data: { kpiId: kpi.id, userId: employeeUser.id, personalTarget: 100 },
    });
    await prisma.kpiAssignment.create({
      data: { kpiId: kpi.id, userId: otherEmployee.id, personalTarget: 100 },
    });

    const manager = { id: managerUser.id, role: "MANAGER" as const, departmentId: sales.id };
    const employee = { id: employeeUser.id, role: "EMPLOYEE" as const, departmentId: sales.id };
    const other = { id: otherEmployee.id, role: "EMPLOYEE" as const, departmentId: sales.id };
    const cycleKey = "2026-11";

    await saveResultDraft(manager, {
      userId: employeeUser.id,
      kpiId: kpi.id,
      cycleKey,
      value: 40,
      note: "Draft reason must stay hidden",
    });
    await expect(
      saveScoreReason(manager, {
        userId: employeeUser.id,
        kpiId: kpi.id,
        cycleKey,
        reason: "Too early",
      }),
    ).rejects.toMatchObject({ code: "BUSINESS_RULE" });

    await confirmResult(manager, {
      userId: employeeUser.id,
      kpiId: kpi.id,
      cycleKey,
      value: 40,
    });
    await confirmResult(manager, {
      userId: otherEmployee.id,
      kpiId: kpi.id,
      cycleKey,
      value: 90,
    });

    await expect(
      saveScoreReason(employee, {
        userId: employeeUser.id,
        kpiId: kpi.id,
        cycleKey,
        reason: "Employee cannot write this",
      }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });

    const saved = await saveScoreReason(manager, {
      userId: employeeUser.id,
      kpiId: kpi.id,
      cycleKey,
      reason: "Missed the weekly call target",
    });
    expect(saved.reason).toBe("Missed the weekly call target");
    await expect(
      saveScoreReason(manager, {
        userId: employeeUser.id,
        kpiId: kpi.id,
        cycleKey,
        reason: "Trying to reopen",
      }),
    ).rejects.toMatchObject({ code: "BUSINESS_RULE" });

    await saveScoreReason(manager, {
      userId: otherEmployee.id,
      kpiId: kpi.id,
      cycleKey,
      reason: "Other person's reason",
    });

    const ownHistory = await scoreHistory(employee, employeeUser.id, kpi.id);
    expect(ownHistory).toEqual([
      expect.objectContaining({ cycleKey, reason: "Missed the weekly call target" }),
    ]);
    expect(JSON.stringify(ownHistory)).not.toContain("Draft reason must stay hidden");
    expect(JSON.stringify(ownHistory)).not.toContain("Other person's reason");

    await expect(scoreHistory(employee, otherEmployee.id, kpi.id)).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
    await expect(scoreHistory(other, employeeUser.id, kpi.id)).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
    await expect(listScores(employee, { userId: otherEmployee.id })).rejects.toMatchObject({
      code: "FORBIDDEN",
    });

    const dashboard = await employeeDashboard(employee);
    expect(JSON.stringify(dashboard)).not.toContain("Missed the weekly call target");
    expect(JSON.stringify(dashboard)).not.toContain("Other person's reason");
    const listed = await listMyKpis(employee);
    expect(JSON.stringify(listed)).not.toContain("Missed the weekly call target");

    const board = await getPersonKpiBoard(manager, employeeUser.id);
    expect(board.kpis[0]?.months[0]?.reason).toBe("Missed the weekly call target");
    await expect(getPersonKpiBoard(employee, otherEmployee.id)).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
  });
});
