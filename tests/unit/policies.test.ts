import { describe, expect, it } from "vitest";

import type { Actor } from "@/server/auth/actor";
import { routeDecision } from "@/server/auth/routeAccess";
import { AppError } from "@/server/lib/errors";
import { tokenRejectionReason, welcomeSendDelayMs } from "@/server/lib/tokens";
import {
  assertActiveUser,
  assertAdmin,
  canAccessAdmin,
  canManageLearner,
  canViewUser,
  userListWhere,
} from "@/server/policies/access";

const admin: Actor = { id: "admin", role: "ADMIN", departmentId: null };
const managerA: Actor = { id: "manager-a", role: "MANAGER", departmentId: "sales" };
const managerB: Actor = { id: "manager-b", role: "MANAGER", departmentId: "eng" };
const employee: Actor = { id: "employee-a", role: "EMPLOYEE", departmentId: "sales" };

describe("route protection", () => {
  it("employee cannot open /admin", () => {
    expect(routeDecision({ pathname: "/admin", role: "EMPLOYEE" })).toBe("forbidden");
    expect(routeDecision({ pathname: "/admin/users", role: "EMPLOYEE" })).toBe(
      "forbidden",
    );
  });

  it("manager cannot open /admin", () => {
    expect(routeDecision({ pathname: "/admin/departments", role: "MANAGER" })).toBe(
      "forbidden",
    );
    expect(routeDecision({ pathname: "/admin/courses", role: "MANAGER" })).toBe(
      "forbidden",
    );
  });

  it("manager Courses routes stay on /manager and stay closed to admins and employees", () => {
    expect(routeDecision({ pathname: "/manager/courses", role: "MANAGER" })).toBe("allow");
    expect(routeDecision({ pathname: "/manager/courses/course-1", role: "MANAGER" })).toBe("allow");
    expect(routeDecision({ pathname: "/manager/courses", role: "EMPLOYEE" })).toBe("forbidden");
    expect(routeDecision({ pathname: "/manager/courses", role: "ADMIN" })).toBe("forbidden");
    expect(routeDecision({ pathname: "/admin/courses", role: "ADMIN" })).toBe("allow");
  });

  it("employee cannot open /manager", () => {
    expect(routeDecision({ pathname: "/manager/team", role: "EMPLOYEE" })).toBe(
      "forbidden",
    );
  });

  it("admin can open /admin and a manager can open /manager", () => {
    expect(routeDecision({ pathname: "/admin/users", role: "ADMIN" })).toBe("allow");
    expect(routeDecision({ pathname: "/manager", role: "MANAGER" })).toBe("allow");
  });

  it("only an admin can send a test email", () => {
    expect(canAccessAdmin(admin)).toBe(true);
    expect(canAccessAdmin(managerA)).toBe(false);
    expect(canAccessAdmin(employee)).toBe(false);
    expect(() => assertAdmin(managerA)).toThrow(AppError);
    expect(() => assertAdmin(employee)).toThrow(AppError);
    expect(() => assertAdmin(admin)).not.toThrow();
    expect(routeDecision({ pathname: "/admin/settings", role: "ADMIN" })).toBe("allow");
    expect(routeDecision({ pathname: "/admin/settings", role: "MANAGER" })).toBe("forbidden");
    expect(routeDecision({ pathname: "/admin/settings", role: "EMPLOYEE" })).toBe("forbidden");
  });

  it("signed-out visitors are sent to login", () => {
    expect(routeDecision({ pathname: "/dashboard", role: null })).toBe("login");
    expect(routeDecision({ pathname: "/api/users", role: null })).toBe(
      "unauthenticated",
    );
    expect(routeDecision({ pathname: "/login", role: null })).toBe("allow");
  });
});

describe("canViewUser", () => {
  it("EC-U12 a manager with no manager is visible only to themself and admins", () => {
    const topManager = { id: "manager-a", managerId: null };
    expect(canViewUser(admin, topManager)).toBe(true);
    expect(canViewUser(managerA, topManager)).toBe(true);
    expect(canViewUser(managerB, topManager)).toBe(false);
    expect(canViewUser(employee, topManager)).toBe(false);
  });

  it("EC-U13 an admin with no department can view any user", () => {
    expect(admin.departmentId).toBeNull();
    expect(canViewUser(admin, { id: "someone", managerId: "manager-b" })).toBe(true);
    expect(routeDecision({ pathname: "/admin", role: "ADMIN" })).toBe("allow");
  });

  it("employee cannot view another user's data", () => {
    expect(
      canViewUser(employee, { id: "employee-b", managerId: "manager-a" }),
    ).toBe(false);
    expect(canViewUser(employee, { id: employee.id, managerId: "manager-a" })).toBe(
      true,
    );
  });

  it("manager cannot view another team's user", () => {
    expect(
      canViewUser(managerA, { id: "eng-employee", managerId: managerB.id }),
    ).toBe(false);
    expect(
      canViewUser(managerA, { id: "sales-employee", managerId: managerA.id }),
    ).toBe(true);
  });
});

describe("canManageLearner", () => {
  it("lets a manager assign anyone in their department, including themselves", () => {
    expect(canManageLearner(managerA, { id: managerA.id, departmentId: "sales" })).toBe(true);
    expect(canManageLearner(managerA, { id: "sales-employee", departmentId: "sales" })).toBe(true);
    expect(canManageLearner(managerA, { id: "other-manager", departmentId: "sales" })).toBe(true);
  });

  it("rejects a manager request for someone outside their department", () => {
    expect(canManageLearner(managerA, { id: "eng-employee", departmentId: "eng" })).toBe(false);
    expect(canManageLearner(managerB, { id: "sales-employee", departmentId: "sales" })).toBe(false);
  });
});

describe("user list scope", () => {
  it("employee cannot list users", () => {
    expect(() =>
      userListWhere(employee, {
        welcomePending: false,
        includeInactive: false,
      }),
    ).toThrow(AppError);
  });

  it("manager list is limited to themself and their team", () => {
    const where = userListWhere(managerA, {
      welcomePending: false,
      includeInactive: false,
    });
    expect(where.AND).toEqual([
      { OR: [{ id: "manager-a" }, { managerId: "manager-a" }] },
    ]);
    expect(JSON.stringify(where)).not.toContain("manager-b");
  });

  it("admin list is not limited to one team", () => {
    const where = userListWhere(admin, {
      welcomePending: false,
      includeInactive: true,
    });
    expect(where.AND).toBeUndefined();
    expect(where.status).toBeUndefined();
  });
});

describe("inactive accounts", () => {
  it("inactive user is rejected immediately", () => {
    expect(() => assertActiveUser({ status: "INACTIVE" })).toThrow(AppError);
    expect(() => assertActiveUser(null)).toThrow(AppError);
    expect(() => assertActiveUser({ status: "ACTIVE" })).not.toThrow();
  });
});

describe("password tokens", () => {
  it("EC-U02 expired welcome link is rejected", () => {
    expect(
      tokenRejectionReason(
        {
          usedAt: null,
          expiresAt: new Date("2026-01-01T00:00:00Z"),
          userStatus: "ACTIVE",
        },
        new Date("2026-01-08T00:00:00Z"),
      ),
    ).toBe("expired");
  });

  it("a used token cannot be reused", () => {
    expect(
      tokenRejectionReason(
        {
          usedAt: new Date("2026-01-02T00:00:00Z"),
          expiresAt: new Date("2026-01-09T00:00:00Z"),
          userStatus: "ACTIVE",
        },
        new Date("2026-01-03T00:00:00Z"),
      ),
    ).toBe("used");
  });

  it("paces welcome sends at the configured per-minute rate", () => {
    expect(welcomeSendDelayMs(0, 20)).toBe(0);
    expect(welcomeSendDelayMs(20, 20)).toBe(60_000);
  });
});
