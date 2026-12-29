import { existsSync } from "node:fs";
import path from "node:path";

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
    throw new Error("Sheet cutover tests only use a local test database");
  }
  if (url.pathname === "/kpi_training" || url.pathname === "/") {
    url.pathname = "/kpi_training_test";
  }
  return url.toString();
}

describe("sheet cutover", () => {
  it("removes the sheet sync implementation", () => {
    const root = path.resolve(import.meta.dirname, "../..");
    expect(existsSync(path.join(root, "src/server/services/sheetSync"))).toBe(false);
    expect(existsSync(path.join(root, "src/app/api/sync/run/route.ts"))).toBe(false);
    expect(existsSync(path.join(root, "src/app/api/sync/status/route.ts"))).toBe(false);
    expect(existsSync(path.join(root, "src/app/api/cron/sync/route.ts"))).toBe(false);
    expect(existsSync(path.join(root, "src/app/(app)/admin/sync/page.tsx"))).toBe(false);
    expect(existsSync(path.join(root, "src/app/api/sync/scores/[id]/auto-assign/route.ts"))).toBe(true);
  });

  if (!testUrl) {
    it.skip("DATABASE_URL_TEST is not set, so sheet cutover is skipped", () => {});
    return;
  }

  const prisma = new PrismaClient({ datasources: { db: { url: testUrl } } });
  const stamp = `cutover-${Date.now()}`;

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it("keeps historical sync rows and existing records", async () => {
    const department = await prisma.department.create({ data: { name: `Sales ${stamp}` } });
    const manager = await prisma.user.create({
      data: {
        email: `mgr-${stamp}@example.com`,
        name: "Manager",
        role: "MANAGER",
        status: "ACTIVE",
        departmentId: department.id,
      },
    });
    const employee = await prisma.user.create({
      data: {
        email: `emp-${stamp}@example.com`,
        name: "Employee",
        role: "EMPLOYEE",
        status: "ACTIVE",
        departmentId: department.id,
        managerId: manager.id,
      },
    });
    const kpi = await prisma.kpi.create({
      data: {
        departmentId: department.id,
        name: `Calls ${stamp}`,
        unit: "count",
        direction: "HIGHER_IS_BETTER",
        target: 100,
        thresholdPct: 80,
        frequency: "MONTHLY",
      },
    });
    const course = await prisma.course.create({
      data: { courseCode: `C-${stamp}`, title: "Course", category: "Sales", status: "PUBLISHED" },
    });
    const run = await prisma.syncRun.create({
      data: { trigger: "MANUAL", status: "SUCCESS", finishedAt: new Date() },
    });
    await prisma.syncIssue.create({
      data: { syncRunId: run.id, tab: "Users", code: "HISTORICAL", message: "kept" },
    });
    const score = await prisma.kpiScore.create({
      data: {
        kpiId: kpi.id,
        userId: employee.id,
        departmentId: department.id,
        cycleKey: "2026-11",
        cycleStart: new Date("2026-10-31T18:30:00.000Z"),
        cycleEnd: new Date("2026-11-30T18:30:00.000Z"),
        value: 90,
        targetAtTime: 100,
        thresholdAtTime: 80,
        directionAtTime: "HIGHER_IS_BETTER",
        achievementPct: 90,
        status: "AT_RISK",
        syncRunId: run.id,
      },
    });
    const assignment = await prisma.assignment.create({
      data: {
        userId: employee.id,
        courseId: course.id,
        source: "KPI_AUTO",
        status: "ASSIGNED",
        triggeringKpiId: kpi.id,
        triggeringScoreId: score.id,
      },
    });

    expect((await prisma.department.findUniqueOrThrow({ where: { id: department.id } })).name).toBe(`Sales ${stamp}`);
    expect((await prisma.user.findUniqueOrThrow({ where: { id: employee.id } })).name).toBe("Employee");
    expect((await prisma.kpi.findUniqueOrThrow({ where: { id: kpi.id } })).name).toBe(`Calls ${stamp}`);
    expect((await prisma.course.findUniqueOrThrow({ where: { id: course.id } })).title).toBe("Course");
    expect(Number((await prisma.kpiScore.findUniqueOrThrow({ where: { id: score.id } })).value)).toBe(90);
    expect((await prisma.kpiScore.findUniqueOrThrow({ where: { id: score.id } })).syncRunId).toBe(run.id);
    expect((await prisma.assignment.findUniqueOrThrow({ where: { id: assignment.id } })).status).toBe("ASSIGNED");
    expect((await prisma.syncRun.findUniqueOrThrow({ where: { id: run.id } })).status).toBe("SUCCESS");
    expect(await prisma.syncIssue.count({ where: { syncRunId: run.id } })).toBe(1);
  });
});
