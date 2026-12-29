import { describe, expect, it } from "vitest";

import {
  assertActiveManagerHead,
  assertCanArchiveDepartment,
  assertCanDeactivate,
  assertCanLeaveManagerRole,
  assertKeepsActiveAdmin,
  assertUniqueDepartmentName,
  rolePlacement,
  type OrgDepartment,
  type OrgUser,
} from "@/server/lib/orgRules";

const sales: OrgDepartment = { id: "sales", name: "Sales", status: "ACTIVE", managerId: "mgr" };
const admin: OrgUser = {
  id: "admin",
  email: "admin@example.com",
  role: "ADMIN",
  status: "ACTIVE",
  departmentId: null,
  managerId: null,
};
const manager: OrgUser = {
  id: "mgr",
  email: "mgr@example.com",
  role: "MANAGER",
  status: "ACTIVE",
  departmentId: "sales",
  managerId: null,
};
const employee: OrgUser = {
  id: "emp",
  email: "emp@example.com",
  role: "EMPLOYEE",
  status: "ACTIVE",
  departmentId: "sales",
  managerId: "mgr",
};

describe("organisation write rules", () => {
  it("rejects a duplicate department name and keeps the existing id out of the check", () => {
    expect(() => assertUniqueDepartmentName("sales", [sales])).toThrow(/already exists/);
    expect(() => assertUniqueDepartmentName("Sales", [sales], "sales")).not.toThrow();
  });

  it("requires an active manager in that department as head", () => {
    expect(() => assertActiveManagerHead(manager, "sales")).not.toThrow();
    expect(() => assertActiveManagerHead({ ...manager, status: "INACTIVE" }, "sales")).toThrow(/active manager/);
    expect(() => assertActiveManagerHead({ ...manager, role: "EMPLOYEE" }, "sales")).toThrow(/active manager/);
    expect(() => assertActiveManagerHead(manager, "eng")).toThrow(/belong to that department/);
  });

  it("archives a department only when no active people remain", () => {
    expect(() => assertCanArchiveDepartment(sales, 1)).toThrow(/active people/);
    expect(() => assertCanArchiveDepartment(sales, 0)).not.toThrow();
  });

  it("keeps admin accounts without a department and requires employee placement", () => {
    expect(rolePlacement({ role: "ADMIN", departmentId: null, managerId: null })).toEqual({
      departmentId: null,
      managerId: null,
    });
    expect(() => rolePlacement({ role: "ADMIN", departmentId: "sales", managerId: null })).toThrow(/no department/);
    expect(() => rolePlacement({ role: "EMPLOYEE", departmentId: "sales", managerId: null })).toThrow(/need a manager/);
    expect(rolePlacement({ role: "MANAGER", departmentId: "sales", managerId: null })).toEqual({
      departmentId: "sales",
      managerId: null,
    });
  });

  it("refuses a save that leaves no active admin", () => {
    expect(() => assertKeepsActiveAdmin([{ ...admin, status: "INACTIVE" }])).toThrow(/no active admin/);
    expect(() => assertKeepsActiveAdmin([admin])).not.toThrow();
  });

  it("blocks deactivation when the person still has reports, heads a department, or is the last admin", () => {
    expect(() =>
      assertCanDeactivate({
        user: manager,
        users: [admin, manager, employee],
        activeReportCount: 1,
        headedDepartment: sales,
      }),
    ).toThrow(/active reports/);
    expect(() =>
      assertCanDeactivate({
        user: manager,
        users: [admin, manager],
        activeReportCount: 0,
        headedDepartment: sales,
      }),
    ).toThrow(/department head/);
    expect(() =>
      assertCanDeactivate({
        user: admin,
        users: [admin],
        activeReportCount: 0,
        headedDepartment: null,
      }),
    ).toThrow(/no active admin/);
    expect(() =>
      assertCanDeactivate({
        user: employee,
        users: [admin, manager, employee],
        activeReportCount: 0,
        headedDepartment: null,
      }),
    ).not.toThrow();
  });

  it("blocks demoting a manager who still heads a department", () => {
    expect(() =>
      assertCanLeaveManagerRole({
        user: manager,
        nextRole: "EMPLOYEE",
        nextStatus: "ACTIVE",
        activeReportCount: 0,
        headedDepartment: sales,
      }),
    ).toThrow(/department head/);
  });
});
