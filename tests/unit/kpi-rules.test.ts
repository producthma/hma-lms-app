import { describe, expect, it } from "vitest";

import {
  assertCanEditCourseLinks,
  assertCanEditKpis,
  assertDirectionUnlocked,
  assertFrequencyUnlocked,
  assertTarget,
  assertThreshold,
  kpiDepartmentForCreate,
} from "@/server/lib/kpiRules";

const manager = { id: "m1", role: "MANAGER" as const, departmentId: "sales" };
const admin = { id: "a1", role: "ADMIN" as const, departmentId: null };
const employee = { id: "e1", role: "EMPLOYEE" as const, departmentId: "sales" };

describe("KPI write rules", () => {
  it("lets a manager edit only their own department and lets an admin edit every department", () => {
    expect(() => assertCanEditKpis(manager, "sales")).not.toThrow();
    expect(() => assertCanEditKpis(manager, "engineering")).toThrow(/own department/);
    expect(() => assertCanEditKpis(admin, "engineering")).not.toThrow();
    expect(() => assertCanEditKpis(employee, "sales")).toThrow(/cannot edit|own department/);
  });

  it("lets a manager change course links only in their own department", () => {
    expect(() => assertCanEditCourseLinks(admin, "engineering")).not.toThrow();
    expect(() => assertCanEditCourseLinks(manager, "sales")).not.toThrow();
    expect(() => assertCanEditCourseLinks(manager, "engineering")).toThrow(/own department/);
    expect(() => assertCanEditCourseLinks(employee, "sales")).toThrow(/own department/);
  });

  it("forces a manager create onto their own department", () => {
    expect(kpiDepartmentForCreate(manager, undefined)).toBe("sales");
    expect(() => kpiDepartmentForCreate(manager, "engineering")).toThrow(/own department/);
    expect(kpiDepartmentForCreate(admin, "engineering")).toBe("engineering");
  });

  it("locks direction and frequency once scores exist", () => {
    expect(() =>
      assertDirectionUnlocked({
        scoreCount: 1,
        current: "HIGHER_IS_BETTER",
        next: "LOWER_IS_BETTER",
      }),
    ).toThrow(/Direction is locked/);
    expect(() =>
      assertFrequencyUnlocked({
        scoreCount: 1,
        current: "MONTHLY",
        next: "QUARTERLY",
      }),
    ).toThrow(/Frequency is locked/);
    expect(() =>
      assertDirectionUnlocked({
        scoreCount: 0,
        current: "HIGHER_IS_BETTER",
        next: "LOWER_IS_BETTER",
      }),
    ).not.toThrow();
  });

  it("requires a positive target and a threshold from 1 to 99", () => {
    expect(assertTarget(10)).toBe(10);
    expect(() => assertTarget(0)).toThrow(/greater than 0/);
    expect(assertThreshold(80)).toBe(80);
    expect(() => assertThreshold(100)).toThrow(/1 to 99/);
  });
});
