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
    throw new Error("Dashboard integration tests only use a local test database");
  }
  if (url.pathname === "/kpi_training" || url.pathname === "/") {
    url.pathname = "/kpi_training_test";
  }
  return url.toString();
}

describe("dashboard integration", () => {
  if (!testUrl) {
    it.skip("DATABASE_URL_TEST is not set, so the dashboard integration test is skipped", () => {});
    return;
  }
  const prisma = new PrismaClient({ datasources: { db: { url: testUrl } } });
  const stamp = `dash-${Date.now()}`;

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it("matches hand-computed team metrics and hides other teams and inactive users", async () => {
    const department = await prisma.department.create({ data: { name: `Sales ${stamp}` } });
    const manager = await prisma.user.create({
      data: { email: `mgr-${stamp}@example.com`, name: "Manager", role: "MANAGER", status: "ACTIVE", departmentId: department.id },
    });
    const other = await prisma.user.create({
      data: { email: `other-${stamp}@example.com`, name: "Other", role: "MANAGER", status: "ACTIVE", departmentId: department.id },
    });
    const active = await prisma.user.create({
      data: { email: `emp-${stamp}@example.com`, name: "Active", role: "EMPLOYEE", status: "ACTIVE", departmentId: department.id, managerId: manager.id },
    });
    const inactive = await prisma.user.create({
      data: { email: `off-${stamp}@example.com`, name: "Inactive", role: "EMPLOYEE", status: "INACTIVE", departmentId: department.id, managerId: manager.id },
    });
    const outsider = await prisma.user.create({
      data: { email: `out-${stamp}@example.com`, name: "Outsider", role: "EMPLOYEE", status: "ACTIVE", departmentId: department.id, managerId: other.id },
    });
    const kpi = await prisma.kpi.create({
      data: { departmentId: department.id, name: `Calls ${stamp}`, unit: "count", direction: "HIGHER_IS_BETTER", target: 100 },
    });
    await prisma.kpiScore.create({
      data: {
        kpiId: kpi.id,
        userId: active.id,
        departmentId: department.id,
        cycleKey: "2026-11",
        cycleStart: new Date("2026-10-31T18:30:00.000Z"),
        cycleEnd: new Date("2026-11-30T18:30:00.000Z"),
        value: 110,
        targetAtTime: 100,
        thresholdAtTime: 80,
        directionAtTime: "HIGHER_IS_BETTER",
        achievementPct: 110,
        status: "ON_TRACK",
      },
    });
    const course = await prisma.course.create({
      data: { courseCode: `D-${stamp}`, title: "Dash course", category: "Sales", status: "PUBLISHED" },
    });
    await prisma.assignment.create({
      data: {
        userId: active.id,
        courseId: course.id,
        source: "MANAGER",
        status: "COMPLETED",
        deadline: new Date("2026-12-01T00:00:00.000Z"),
        completedAt: new Date("2026-11-20T00:00:00.000Z"),
        bestScorePct: 90,
        createdAt: new Date("2026-11-01T00:00:00.000Z"),
      },
    });
    const { managerDashboard } = await import("@/server/services/dashboard.service");
    const dashboard = await managerDashboard(
      { id: manager.id, role: "MANAGER", departmentId: department.id },
      { from: new Date("2026-10-01T00:00:00.000Z"), to: new Date("2026-12-18T00:00:00.000Z") },
      new Date("2026-12-18T00:00:00.000Z"),
    );
    expect(dashboard.heatmap.rows.map((row) => row.user.id)).toEqual([active.id]);
    expect(dashboard.heatmap.rows[0]?.cells[0]).toMatchObject({ status: "ON_TRACK", achievementPct: 110 });
    expect(dashboard.tiles.completed).toBe(1);
    expect(dashboard.metrics.completionRate).toBe(100);
    expect(dashboard.metrics.onTimeRate).toBe(100);
    expect(dashboard.heatmap.rows.some((row) => row.user.id === inactive.id || row.user.id === outsider.id)).toBe(false);
  });

  it("loads an organisation dashboard for about 200 users in under 3 seconds", async () => {
    const department = await prisma.department.create({ data: { name: `Perf ${stamp}` } });
    await prisma.user.createMany({
      data: Array.from({ length: 200 }, (_, index) => ({
        email: `perf-${stamp}-${index}@example.com`,
        name: `Perf ${index}`,
        role: "EMPLOYEE" as const,
        status: "ACTIVE" as const,
        departmentId: department.id,
      })),
    });
    const admin = await prisma.user.create({
      data: { email: `admin-${stamp}@example.com`, name: "Admin", role: "ADMIN", status: "ACTIVE" },
    });
    const started = Date.now();
    const { adminDashboard } = await import("@/server/services/dashboard.service");
    const dashboard = await adminDashboard({ id: admin.id, role: "ADMIN", departmentId: null }, { departmentId: department.id });
    expect(Date.now() - started).toBeLessThan(3000);
    expect(dashboard.tiles.activeUsers).toBe(200);
  });
});
