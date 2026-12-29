import { describe, expect, it } from "vitest";

import * as scoreRoutes from "@/app/api/scores/route";
import { canViewUser } from "@/server/policies/access";
import { planKpiSync, scoreNotifications, type DbKpi, type DbScore } from "@/server/services/sheetSync/planKpiSync";

const kpiHeaders = ["department", "kpiname", "unit", "direction", "target", "thresholdpct", "frequency", "status"];
const actualHeaders = ["employeeemail", "kpiname", "cyclekey", "value", "final", "department"];

function kpiRow(overrides: string[] = []) {
  return ["Sales", "Calls", "count", "HIGHER_IS_BETTER", "100", "80", "MONTHLY", "ACTIVE", ...overrides];
}

function plan(input: {
  kpis?: string[][];
  actuals?: string[][];
  exclusions?: string[][];
  dbKpis?: DbKpi[];
  dbScores?: DbScore[];
  employees?: { id: string; email: string; departmentName: string | null; status: "ACTIVE" | "INACTIVE" }[];
  now?: Date;
}) {
  return planKpiSync({
    kpis: input.kpis ?? [kpiHeaders, kpiRow()],
    actuals: input.actuals ?? [actualHeaders, ["a@example.com", "Calls", "2026-11", "80", "TRUE", ""]],
    exclusions: input.exclusions,
    dbKpis: input.dbKpis ?? [],
    dbScores: input.dbScores ?? [],
    employees: input.employees ?? [
      { id: "u1", email: "a@example.com", departmentName: "Sales", status: "ACTIVE" },
    ],
    now: input.now ?? new Date("2026-12-15T00:00:00.000Z"),
  });
}

function storedKpi(overrides: Partial<DbKpi> = {}): DbKpi {
  return {
    id: "kpi1",
    departmentName: "Sales",
    name: "Calls",
    direction: "HIGHER_IS_BETTER",
    frequency: "MONTHLY",
    target: 100,
    thresholdPct: 80,
    status: "ACTIVE",
    unit: "count",
    scoreCount: 1,
    ...overrides,
  };
}

describe("KPI and score sync", () => {
  it("EC-K09 keeps the stored target when the sheet target changes", () => {
    const result = plan({
      kpis: [kpiHeaders, ["Sales", "Calls", "count", "HIGHER_IS_BETTER", "200", "80", "MONTHLY", "ACTIVE"]],
      dbKpis: [storedKpi({ target: 100 })],
      dbScores: [
        {
          id: "s1",
          kpiId: "kpi1",
          userId: "u1",
          cycleKey: "2026-11",
          value: 50,
          targetAtTime: 100,
          thresholdAtTime: 80,
          directionAtTime: "HIGHER_IS_BETTER",
        },
      ],
      actuals: [actualHeaders, ["a@example.com", "Calls", "2026-11", "80", "TRUE", ""]],
    });
    expect(result.kpis[0]?.target).toBe(200);
    expect(result.scores[0]?.targetAtTime).toBe(100);
    expect(result.scores[0]?.achievementPct).toBe(80);
    expect(result.scores[0]?.previousValue).toBe(50);
  });

  it("EC-K10 rejects a direction change after scores exist", () => {
    const result = plan({
      kpis: [kpiHeaders, ["Sales", "Calls", "count", "LOWER_IS_BETTER", "100", "80", "QUARTERLY", "ACTIVE"]],
      dbKpis: [storedKpi()],
      actuals: [actualHeaders],
    });
    expect(result.issues.some((issue) => issue.code === "KPI_LOCKED_FIELD")).toBe(true);
    expect(result.kpis[0]?.direction).toBe("HIGHER_IS_BETTER");
    expect(result.kpis[0]?.frequency).toBe("MONTHLY");
    expect(result.kpis[0]?.target).toBe(100);
  });

  it("EC-K11 treats a renamed KPI as new and leaves the old one", () => {
    const result = plan({
      kpis: [kpiHeaders, ["Sales", "Calls made", "count", "HIGHER_IS_BETTER", "100", "80", "MONTHLY", "ACTIVE"]],
      dbKpis: [storedKpi()],
      actuals: [actualHeaders],
    });
    expect(result.kpis[0]?.existingId).toBeNull();
    expect(result.issues.some((issue) => issue.code === "MISSING_FROM_SHEET" && issue.rowKey === "Calls")).toBe(true);
    expect(result.scores).toHaveLength(0);
  });

  it("EC-K12 skips a new result for an archived KPI", () => {
    const result = plan({
      kpis: [kpiHeaders, ["Sales", "Calls", "count", "HIGHER_IS_BETTER", "100", "80", "MONTHLY", "ARCHIVED"]],
    });
    expect(result.scores).toHaveLength(0);
    expect(result.issues.some((issue) => issue.message === "KPI is archived.")).toBe(true);
  });

  it("EC-K13 skips an excluded employee", () => {
    const result = plan({
      exclusions: [
        ["employeeemail", "department", "kpiname"],
        ["a@example.com", "Sales", "Calls"],
      ],
    });
    expect(result.scores).toHaveLength(0);
    expect(result.issues.some((issue) => issue.message === "Employee is excluded from this KPI.")).toBe(true);
  });

  it("EC-K14 records only final true and leaves a withdrawn score", () => {
    const missing = plan({
      actuals: [actualHeaders, ["a@example.com", "Calls", "2026-11", "80", "FALSE", ""]],
    });
    expect(missing.scores).toHaveLength(0);
    expect(missing.issues.some((issue) => issue.code === "NOT_FINAL")).toBe(true);

    const withdrawn = plan({
      dbKpis: [storedKpi()],
      dbScores: [
        {
          id: "s1",
          kpiId: "kpi1",
          userId: "u1",
          cycleKey: "2026-11",
          value: 80,
          targetAtTime: 100,
          thresholdAtTime: 80,
          directionAtTime: "HIGHER_IS_BETTER",
        },
      ],
      actuals: [actualHeaders, ["a@example.com", "Calls", "2026-11", "10", "FALSE", ""]],
    });
    expect(withdrawn.scores).toHaveLength(0);
    expect(withdrawn.issues.some((issue) => issue.code === "FINAL_WITHDRAWN")).toBe(true);
  });

  it("EC-K16 recomputes a changed value from the stored snapshot", () => {
    const result = plan({
      kpis: [kpiHeaders, ["Sales", "Calls", "count", "LOWER_IS_BETTER", "50", "90", "MONTHLY", "ACTIVE"]],
      dbKpis: [storedKpi({ target: 100, thresholdPct: 80 })],
      dbScores: [
        {
          id: "s1",
          kpiId: "kpi1",
          userId: "u1",
          cycleKey: "2026-11",
          value: 80,
          targetAtTime: 100,
          thresholdAtTime: 80,
          directionAtTime: "HIGHER_IS_BETTER",
        },
      ],
      actuals: [actualHeaders, ["a@example.com", "Calls", "2026-11", "50", "TRUE", ""]],
    });
    expect(result.scores[0]).toMatchObject({
      changed: true,
      previousValue: 80,
      targetAtTime: 100,
      thresholdAtTime: 80,
      directionAtTime: "HIGHER_IS_BETTER",
      achievementPct: 50,
      status: "CRITICAL",
    });
  });

  it("EC-K17 leaves an unchanged value unwritten", () => {
    const result = plan({
      dbKpis: [storedKpi()],
      dbScores: [
        {
          id: "s1",
          kpiId: "kpi1",
          userId: "u1",
          cycleKey: "2026-11",
          value: 80,
          targetAtTime: 100,
          thresholdAtTime: 80,
          directionAtTime: "HIGHER_IS_BETTER",
        },
      ],
    });
    expect(result.scores[0]).toMatchObject({ existingId: "s1", changed: false, notify: false });
  });

  it("EC-S13 skips a blank value without an issue", () => {
    const result = plan({
      actuals: [actualHeaders, ["a@example.com", "Calls", "2026-11", "", "TRUE", ""]],
    });
    expect(result.scores).toHaveLength(0);
    expect(result.issues.filter((issue) => issue.tab === "Actuals")).toHaveLength(0);
  });

  it("EC-S14 warns when the cycle has not ended", () => {
    const result = plan({
      actuals: [actualHeaders, ["a@example.com", "Calls", "2026-12", "80", "TRUE", ""]],
      now: new Date("2026-12-15T00:00:00.000Z"),
    });
    expect(result.scores).toHaveLength(0);
    expect(result.issues.some((issue) => issue.code === "CYCLE_NOT_ENDED")).toBe(true);
  });

  it("EC-S15 rejects comma and percent text", () => {
    const result = plan({
      actuals: [actualHeaders, ["a@example.com", "Calls", "2026-11", "80%", "TRUE", ""]],
    });
    expect(result.scores).toHaveLength(0);
    expect(result.issues.some((issue) => issue.code === "INVALID_VALUE")).toBe(true);
  });

  it("EC-U09 stores the score against the actuals department", () => {
    const result = plan({
      kpis: [
        kpiHeaders,
        kpiRow(),
        ["Support", "Calls", "count", "HIGHER_IS_BETTER", "40", "80", "MONTHLY", "ACTIVE"],
      ],
      actuals: [actualHeaders, ["a@example.com", "Calls", "2026-11", "20", "TRUE", "Support"]],
    });
    expect(result.scores[0]?.departmentName).toBe("Support");
    expect(result.scores[0]?.targetAtTime).toBe(40);
  });

  it("EC-U11 scores an inactive employee without a notification", () => {
    const result = plan({
      employees: [{ id: "u1", email: "a@example.com", departmentName: "Sales", status: "INACTIVE" }],
    });
    expect(result.scores[0]?.notify).toBe(false);
    expect(scoreNotifications(result.scores)).toEqual([]);
  });

  it("records one KPI_SCORE_RECORDED summary per employee", () => {
    const result = plan({
      kpis: [
        kpiHeaders,
        kpiRow(),
        ["Sales", "Visits", "count", "HIGHER_IS_BETTER", "10", "80", "MONTHLY", "ACTIVE"],
      ],
      actuals: [
        actualHeaders,
        ["a@example.com", "Calls", "2026-11", "80", "TRUE", ""],
        ["a@example.com", "Visits", "2026-11", "10", "TRUE", ""],
      ],
    });
    expect(scoreNotifications(result.scores)).toEqual([{ userId: "u1", count: 2 }]);
  });

  it("keeps the score list read-only and leaves writes on the results routes", () => {
    expect(typeof scoreRoutes.GET).toBe("function");
    expect("POST" in scoreRoutes).toBe(false);
    expect("PUT" in scoreRoutes).toBe(false);
    expect("PATCH" in scoreRoutes).toBe(false);
    expect("DELETE" in scoreRoutes).toBe(false);
  });

  it("stops a manager reading another team's scores", () => {
    const manager = { id: "m1", role: "MANAGER" as const, departmentId: "sales" };
    expect(canViewUser(manager, { id: "e1", managerId: "m1" })).toBe(true);
    expect(canViewUser(manager, { id: "e2", managerId: "m2" })).toBe(false);
  });
});
