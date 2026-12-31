import { Prisma, PrismaClient } from "@prisma/client";
import { afterAll, describe, expect, it } from "vitest";

const testUrl = dedicatedTestUrl();
if (testUrl) {
  process.env.DATABASE_URL = withSingleConnection(testUrl);
}

function dedicatedTestUrl(): string {
  const raw = process.env.DATABASE_URL_TEST?.trim() ?? "";
  if (!raw) {
    return "";
  }
  const url = new URL(raw);
  if (url.hostname !== "localhost" && url.hostname !== "127.0.0.1") {
    throw new Error("Score reason save tests only use a local test database");
  }
  if (url.pathname === "/kpi_training" || url.pathname === "/") {
    url.pathname = "/kpi_training_test";
  }
  return url.toString();
}

function withSingleConnection(raw: string): string {
  const url = new URL(raw);
  url.searchParams.set("connection_limit", "1");
  url.searchParams.set("pool_timeout", "5");
  return url.toString();
}

describe("saving a confirmed score reason", () => {
  if (!testUrl) {
    it.skip("DATABASE_URL_TEST is not set, so score reason save tests are skipped", () => {});
    return;
  }

  const prisma = new PrismaClient({ datasources: { db: { url: testUrl } } });
  const stamp = `reason-save-${Date.now()}`;

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it("saving a reason succeeds when the Prisma pool has one connection", async () => {
    const { saveScoreReason } = await import("@/server/services/result.service");
    const fixture = await createConfirmedScore(prisma, stamp, "open");
    const saved = await saveScoreReason(fixture.manager, {
      userId: fixture.employeeUser.id,
      kpiId: fixture.kpi.id,
      cycleKey: fixture.cycleKey,
      reason: "Missed the weekly call target",
    });
    expect(saved.reason).toBe("Missed the weekly call target");
    const score = await prisma.kpiScore.findUniqueOrThrow({ where: { id: saved.id } });
    expect(score.note).toBe("Missed the weekly call target");
  });

  it("saving a reason is refused when an old correction reason is already saved", async () => {
    const { confirmResult, saveScoreReason } = await import("@/server/services/result.service");
    const fixture = await createConfirmedScore(prisma, stamp, "old");
    await confirmResult(fixture.manager, {
      userId: fixture.employeeUser.id,
      kpiId: fixture.kpi.id,
      cycleKey: fixture.cycleKey,
      value: 55,
      reason: "Recounted the old calls",
    });
    const before = await prisma.kpiScore.findUniqueOrThrow({
      where: {
        kpiId_userId_cycleKey: {
          kpiId: fixture.kpi.id,
          userId: fixture.employeeUser.id,
          cycleKey: fixture.cycleKey,
        },
      },
    });
    expect(before.note).toBeNull();
    await expect(
      saveScoreReason(fixture.manager, {
        userId: fixture.employeeUser.id,
        kpiId: fixture.kpi.id,
        cycleKey: fixture.cycleKey,
        reason: "Trying to replace the old reason",
      }),
    ).rejects.toMatchObject({ code: "BUSINESS_RULE", message: "This reason is already saved" });
    const after = await prisma.kpiScore.findUniqueOrThrow({ where: { id: before.id } });
    expect(after.note).toBeNull();
  });
});

async function createConfirmedScore(prisma: PrismaClient, stamp: string, label: string) {
  const { confirmResult } = await import("@/server/services/result.service");
  const sales = await prisma.department.create({ data: { name: `Sales ${label} ${stamp}` } });
  const managerUser = await prisma.user.create({
    data: {
      email: `mgr-${label}-${stamp}@example.com`,
      name: "Manager",
      role: "MANAGER",
      status: "ACTIVE",
      departmentId: sales.id,
    },
  });
  const employeeUser = await prisma.user.create({
    data: {
      email: `emp-${label}-${stamp}@example.com`,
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
      name: `Calls ${label} ${stamp}`,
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
  const cycleKey = "2026-11";
  await confirmResult(manager, {
    userId: employeeUser.id,
    kpiId: kpi.id,
    cycleKey,
    value: 40,
  });
  return { manager, employeeUser, kpi, cycleKey };
}
