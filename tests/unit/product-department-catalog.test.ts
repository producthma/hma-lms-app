import { describe, expect, it } from "vitest";

import {
  PRODUCT_APPLY_MAX_WAIT_MS,
  PRODUCT_APPLY_TIMEOUT_MS,
  PRODUCT_KPIS,
  PRODUCT_PEOPLE,
  PRODUCT_THRESHOLD_PCT,
  kpiAppliesTo,
  parseProductScriptArgs,
  plannedAssignments,
  plannedExclusions,
  sheetPercentToApp,
} from "@/server/lib/productDepartmentCatalog";

describe("Product department catalogue", () => {
  it("lists four people, with Sabir as the manager", () => {
    expect(PRODUCT_PEOPLE).toHaveLength(4);
    expect(PRODUCT_PEOPLE.find((person) => person.key === "sabir")).toMatchObject({
      email: "skjk578@gmail.com",
      role: "MANAGER",
    });
    expect(PRODUCT_PEOPLE.filter((person) => person.role === "EMPLOYEE").map((person) => person.email)).toEqual([
      "pavitra@example.com",
      "shivam@example.com",
      "rutvi@example.com",
    ]);
  });

  it("stores 17 monthly Q1 targets and scales sheet percents to the app percent scale", () => {
    expect(PRODUCT_KPIS).toHaveLength(17);
    expect(PRODUCT_THRESHOLD_PCT).toBe(80);
    expect(sheetPercentToApp(0.95)).toBe(95);
    expect(sheetPercentToApp(1)).toBe(100);
    expect(PRODUCT_KPIS.find((kpi) => kpi.name.startsWith("Client satisfaction"))?.target).toBe(95);
    expect(PRODUCT_KPIS.find((kpi) => kpi.name.startsWith("New product milestone"))?.target).toBe(100);
    expect(PRODUCT_KPIS.find((kpi) => kpi.name.startsWith("Product revenue"))?.target).toBe(5000);
    expect(PRODUCT_KPIS.find((kpi) => kpi.name.startsWith("Traffic from free tools"))?.target).toBe(50);
  });

  it("stores Rutvi's builds KPI as the on-time rate 95", () => {
    const builds = PRODUCT_KPIS.find((kpi) => kpi.name.startsWith("New product or feature builds"));
    expect(builds).toMatchObject({ unit: "%", target: 95 });
    expect(builds?.description).toMatch(/on-time rate/i);
  });

  it("gives each person their own KPIs plus the two shared KPIs", () => {
    const exclusions = plannedExclusions();
    expect(exclusions).toHaveLength(45);
    expect(plannedAssignments()).toHaveLength(23);
    for (const person of PRODUCT_PEOPLE) {
      const visible = PRODUCT_KPIS.filter((kpi) => kpiAppliesTo(kpi, person.key));
      const shared = visible.filter((kpi) => kpi.owners === "shared");
      expect(shared).toHaveLength(2);
      expect(visible.every((kpi) => kpi.owners === "shared" || kpi.owners.includes(person.key))).toBe(true);
    }
    expect(PRODUCT_KPIS.filter((kpi) => kpiAppliesTo(kpi, "sabir"))).toHaveLength(5);
    expect(PRODUCT_KPIS.filter((kpi) => kpiAppliesTo(kpi, "pavitra"))).toHaveLength(6);
    expect(PRODUCT_KPIS.filter((kpi) => kpiAppliesTo(kpi, "shivam"))).toHaveLength(7);
    expect(PRODUCT_KPIS.filter((kpi) => kpiAppliesTo(kpi, "rutvi"))).toHaveLength(5);
  });

  it("defaults to a dry run and reads --apply", () => {
    expect(parseProductScriptArgs([])).toEqual({ apply: false, actorEmail: null });
    expect(parseProductScriptArgs(["--apply", "--actor-email", "Admin@Example.com"])).toEqual({
      apply: true,
      actorEmail: "admin@example.com",
    });
  });

  it("gives the apply transaction a long timeout for a remote database", () => {
    expect(PRODUCT_APPLY_TIMEOUT_MS).toBe(120_000);
    expect(PRODUCT_APPLY_MAX_WAIT_MS).toBe(20_000);
  });
});
