import { describe, expect, it } from "vitest";

import {
  assertCanEnterResults,
  assertEndedCycle,
  assertRawValue,
  assertResultInScope,
} from "@/server/lib/resultRules";

const admin = { id: "a1", role: "ADMIN" as const, departmentId: null };
const manager = { id: "m1", role: "MANAGER" as const, departmentId: "sales" };
const employee = { id: "e1", role: "EMPLOYEE" as const, departmentId: "sales" };

describe("result entry rules", () => {
  it("lets managers and admins enter results and keeps employees view-only", () => {
    expect(() => assertCanEnterResults(admin)).not.toThrow();
    expect(() => assertCanEnterResults(manager)).not.toThrow();
    expect(() => assertCanEnterResults(employee)).toThrow(/manager or admin/);
  });

  it("limits a manager to their own team", () => {
    expect(() =>
      assertResultInScope(manager, { id: "e1", managerId: "m1", departmentId: "sales" }, "sales"),
    ).not.toThrow();
    expect(() =>
      assertResultInScope(manager, { id: "e2", managerId: "m2", departmentId: "sales" }, "sales"),
    ).toThrow(/own team/);
    expect(() =>
      assertResultInScope(manager, { id: "m1", managerId: null, departmentId: "sales" }, "sales"),
    ).toThrow(/own team/);
    expect(() =>
      assertResultInScope(admin, { id: "e2", managerId: "m2", departmentId: "engineering" }, "engineering"),
    ).not.toThrow();
  });

  it("accepts a raw value and rejects a negative value", () => {
    expect(assertRawValue(0)).toBe(0);
    expect(() => assertRawValue(-1)).toThrow(/zero or greater/);
  });

  it("accepts only an ended cycle that matches the KPI frequency", () => {
    const now = new Date("2026-12-15T00:00:00.000Z");
    expect(assertEndedCycle("2026-11", "MONTHLY", now, "Asia/Kolkata")).toBe("2026-11");
    expect(() => assertEndedCycle("2026-12", "MONTHLY", now, "Asia/Kolkata")).toThrow(/ended/);
    expect(() => assertEndedCycle("2026-Q4", "MONTHLY", now, "Asia/Kolkata")).toThrow(/frequency/);
  });
});
