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

  it("counts an old correction reason, hides its box, and shows it only to that employee", async () => {
    const { confirmResult, getResultGrid, saveResultDraft, saveScoreReason } = await import(
      "@/server/services/result.service"
    );
    const { scoreHistory } = await import("@/server/services/score.service");
    const { getPersonKpiBoard } = await import("@/server/services/personKpi.service");
    const { openReasonBoxes, reasonProgress } = await import("@/server/lib/scoreReasons");

    const sales = await prisma.department.create({ data: { name: `Sales old ${stamp}` } });
    const managerUser = await prisma.user.create({
      data: {
        email: `mgr-old-${stamp}@example.com`,
        name: "Manager",
        role: "MANAGER",
        status: "ACTIVE",
        departmentId: sales.id,
      },
    });
    const employeeUser = await prisma.user.create({
      data: {
        email: `emp-old-${stamp}@example.com`,
        name: "Employee",
        role: "EMPLOYEE",
        status: "ACTIVE",
        departmentId: sales.id,
        managerId: managerUser.id,
      },
    });
    const otherEmployee = await prisma.user.create({
      data: {
        email: `other-old-${stamp}@example.com`,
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
        name: `Calls old ${stamp}`,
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
    expect(await scoreHistory(employee, employeeUser.id, kpi.id)).toEqual([]);

    await confirmResult(manager, {
      userId: employeeUser.id,
      kpiId: kpi.id,
      cycleKey,
      value: 40,
    });
    await confirmResult(manager, {
      userId: employeeUser.id,
      kpiId: kpi.id,
      cycleKey,
      value: 55,
      reason: "Recounted the old calls",
    });
    await confirmResult(manager, {
      userId: otherEmployee.id,
      kpiId: kpi.id,
      cycleKey,
      value: 70,
    });

    const score = await prisma.kpiScore.findUniqueOrThrow({
      where: { kpiId_userId_cycleKey: { kpiId: kpi.id, userId: employeeUser.id, cycleKey } },
    });
    expect(score.note).toBeNull();

    const grid = await getResultGrid(manager, { cycleKey });
    const ownCell = grid.rows
      .find((row) => row.user.id === employeeUser.id)
      ?.cells.find((cell) => cell.kpiId === kpi.id);
    expect(ownCell?.confirmed?.reason).toBe("Recounted the old calls");
    const items = grid.rows.flatMap((row) =>
      row.cells.flatMap((cell) =>
        cell.confirmed
          ? [{ key: `${row.user.id}:${cell.kpiId}`, reason: cell.confirmed.reason }]
          : [],
      ),
    );
    expect(reasonProgress(items).label).toBe("1 of 2 reasons added");
    expect(openReasonBoxes(items).map((item) => item.key)).toEqual([`${otherEmployee.id}:${kpi.id}`]);

    await expect(
      saveScoreReason(manager, {
        userId: employeeUser.id,
        kpiId: kpi.id,
        cycleKey,
        reason: "Trying to replace the old reason",
      }),
    ).rejects.toMatchObject({ code: "BUSINESS_RULE" });

    const ownHistory = await scoreHistory(employee, employeeUser.id, kpi.id);
    expect(ownHistory).toEqual([expect.objectContaining({ cycleKey, reason: "Recounted the old calls" })]);
    expect(JSON.stringify(ownHistory)).not.toContain("Draft reason must stay hidden");
    await confirmResult(manager, {
      userId: otherEmployee.id,
      kpiId: kpi.id,
      cycleKey,
      value: 75,
      reason: "Other person's old reason",
    });
    expect(JSON.stringify(await scoreHistory(employee, employeeUser.id, kpi.id))).not.toContain(
      "Other person's old reason",
    );
    await expect(scoreHistory(employee, otherEmployee.id, kpi.id)).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
    await expect(scoreHistory(other, employeeUser.id, kpi.id)).rejects.toMatchObject({
      code: "FORBIDDEN",
    });

    const board = await getPersonKpiBoard(manager, employeeUser.id);
    expect(board.kpis[0]?.months[0]?.reason).toBe("Recounted the old calls");
    await expect(getPersonKpiBoard(employee, otherEmployee.id)).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
  });

  it("counts a new-style reason and shows a result with both reasons once", async () => {
    const { confirmResult, getResultGrid, saveScoreReason } = await import("@/server/services/result.service");
    const { scoreHistory } = await import("@/server/services/score.service");

    const sales = await prisma.department.create({ data: { name: `Sales both ${stamp}` } });
    const managerUser = await prisma.user.create({
      data: {
        email: `mgr-both-${stamp}@example.com`,
        name: "Manager",
        role: "MANAGER",
        status: "ACTIVE",
        departmentId: sales.id,
      },
    });
    const employeeUser = await prisma.user.create({
      data: {
        email: `emp-both-${stamp}@example.com`,
        name: "Employee",
        role: "EMPLOYEE",
        status: "ACTIVE",
        departmentId: sales.id,
        managerId: managerUser.id,
      },
    });
    const kpi = await prisma.kpi.create({
      data: {
        departmentId: sales.id,
        name: `Calls both ${stamp}`,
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

    const manager = { id: managerUser.id, role: "MANAGER" as const, departmentId: sales.id };
    const employee = { id: employeeUser.id, role: "EMPLOYEE" as const, departmentId: sales.id };
    const cycleKey = "2026-11";

    await confirmResult(manager, {
      userId: employeeUser.id,
      kpiId: kpi.id,
      cycleKey,
      value: 40,
    });
    const saved = await saveScoreReason(manager, {
      userId: employeeUser.id,
      kpiId: kpi.id,
      cycleKey,
      reason: "Missed the weekly call target",
    });
    expect(saved.reason).toBe("Missed the weekly call target");

    const afterNew = await getResultGrid(manager, { cycleKey });
    expect(afterNew.rows[0]?.cells[0]?.confirmed?.reason).toBe("Missed the weekly call target");
    expect(await scoreHistory(employee, employeeUser.id, kpi.id)).toEqual([
      expect.objectContaining({ reason: "Missed the weekly call target" }),
    ]);

    await confirmResult(manager, {
      userId: employeeUser.id,
      kpiId: kpi.id,
      cycleKey,
      value: 42,
      reason: "Older correction reason",
    });
    const score = await prisma.kpiScore.findUniqueOrThrow({
      where: { kpiId_userId_cycleKey: { kpiId: kpi.id, userId: employeeUser.id, cycleKey } },
    });
    expect(score.note).toBe("Missed the weekly call target");
    const history = await scoreHistory(employee, employeeUser.id, kpi.id);
    expect(history).toHaveLength(1);
    expect(history[0]?.reason).toBe("Missed the weekly call target");
    expect(JSON.stringify(history)).not.toContain("Older correction reason");
    const grid = await getResultGrid(manager, { cycleKey });
    expect(grid.rows[0]?.cells[0]?.confirmed?.reason).toBe("Missed the weekly call target");
  });
});
