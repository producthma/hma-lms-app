import { readFileSync } from "node:fs";

import { PrismaClient } from "@prisma/client";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

function testDatabaseUrl(): string {
  const text = readFileSync(".env", "utf8");
  const line = text.split("\n").find((item) => item.startsWith("DATABASE_URL="));
  if (!line) {
    throw new Error("DATABASE_URL is required to reach the local test database");
  }
  const url = new URL(line.slice("DATABASE_URL=".length));
  if (url.hostname !== "localhost" && url.hostname !== "127.0.0.1") {
    throw new Error("Concurrency test refuses a non-local database");
  }
  url.pathname = "/kpi_training_test";
  return url.toString();
}

const prisma = new PrismaClient({ datasources: { db: { url: testDatabaseUrl() } } });
const stamp = `conc-${Date.now()}`;

describe("auto-assignment concurrency", () => {
  let userId = "";
  let courseId = "";
  let scoreId = "";

  beforeAll(async () => {
    const department = await prisma.department.create({ data: { name: `Dept ${stamp}` } });
    const user = await prisma.user.create({
      data: {
        email: `${stamp}@example.com`,
        name: "Concurrent",
        role: "EMPLOYEE",
        status: "ACTIVE",
        departmentId: department.id,
      },
    });
    const kpi = await prisma.kpi.create({
      data: {
        departmentId: department.id,
        name: `KPI ${stamp}`,
        unit: "count",
        direction: "HIGHER_IS_BETTER",
        target: 100,
      },
    });
    const course = await prisma.course.create({
      data: { courseCode: stamp, title: "Concurrent course", category: "Sales", status: "PUBLISHED" },
    });
    const score = await prisma.kpiScore.create({
      data: {
        kpiId: kpi.id,
        userId: user.id,
        departmentId: department.id,
        cycleKey: "2026-11",
        cycleStart: new Date("2026-10-31T18:30:00.000Z"),
        cycleEnd: new Date("2026-11-30T18:30:00.000Z"),
        value: 50,
        targetAtTime: 100,
        thresholdAtTime: 80,
        directionAtTime: "HIGHER_IS_BETTER",
        achievementPct: 50,
        status: "CRITICAL",
      },
    });
    userId = user.id;
    courseId = course.id;
    scoreId = score.id;
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it("EC-A03 keeps one active assignment when two saves race", async () => {
    const create = () => prisma.assignment.create({
      data: {
        userId,
        courseId,
        source: "KPI_AUTO",
        triggeringScoreId: scoreId,
        status: "ASSIGNED",
      },
    });
    const results = await Promise.allSettled([create(), create()]);
    const created = results.filter((result) => result.status === "fulfilled");
    const rejected = results.filter((result) => result.status === "rejected");
    expect(created).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    const rows = await prisma.assignment.findMany({ where: { userId, courseId, status: "ASSIGNED" } });
    expect(rows).toHaveLength(1);
  });
});
