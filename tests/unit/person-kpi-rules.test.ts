import { describe, expect, it } from "vitest";

import { assertCanEditPersonKpis, canEditPersonKpis, canViewPersonKpis } from "@/server/lib/personKpiRules";

const admin = { id: "a1", role: "ADMIN" as const };
const manager = { id: "m1", role: "MANAGER" as const };
const employee = { id: "e1", role: "EMPLOYEE" as const };
const report = { id: "e1", managerId: "m1", role: "EMPLOYEE" as const, departmentId: "sales" };

describe("person KPI permissions", () => {
  it("lets an admin edit anyone and a manager edit only their team", () => {
    expect(() => assertCanEditPersonKpis(admin, report)).not.toThrow();
    expect(() => assertCanEditPersonKpis(manager, report)).not.toThrow();
    expect(() =>
      assertCanEditPersonKpis(manager, { id: "e2", managerId: "m2", role: "EMPLOYEE", departmentId: "sales" }),
    ).toThrow(/team/);
    expect(() =>
      assertCanEditPersonKpis(manager, { id: "m1", managerId: null, role: "MANAGER", departmentId: "sales" }),
    ).toThrow(/team/);
    expect(() => assertCanEditPersonKpis(employee, report)).toThrow(/team/);
    expect(canEditPersonKpis(admin, report)).toBe(true);
    expect(canEditPersonKpis(manager, report)).toBe(true);
    expect(
      canEditPersonKpis(manager, { id: "e2", managerId: "m2", role: "EMPLOYEE", departmentId: "sales" }),
    ).toBe(false);
    expect(canEditPersonKpis(employee, report)).toBe(false);
  });

  it("lets a person view their own KPIs", () => {
    expect(canViewPersonKpis(employee, { id: "e1", managerId: "m1" })).toBe(true);
    expect(canViewPersonKpis(employee, { id: "e2", managerId: "m1" })).toBe(false);
  });
});
