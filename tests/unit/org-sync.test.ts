import { describe, expect, it } from "vitest";

import { routeDecision } from "@/server/auth/routeAccess";
import { buildBatchGetRequest, SHEETS_READONLY_SCOPE } from "@/server/services/sheetSync/googleSheetReader";
import { planOrgSync } from "@/server/services/sheetSync/planOrgSync";
import { syncIsStale } from "@/server/services/sheetSync/runSync";
import type { DbUser } from "@/server/services/sheetSync/types";

const headers = ["email", "name", "role", "department", "managerEmail", "jobTitle", "employeeCode", "status"];

function sheet(users: string[][], departments: string[][] = [["name", "managerEmail"], ["Sales", "boss@example.com"]]) {
  return {
    Departments: departments,
    Users: [headers, ...users],
  };
}

function user(overrides: Partial<DbUser> = {}): DbUser {
  return {
    id: "u1",
    email: "person@example.com",
    name: "Person",
    role: "EMPLOYEE",
    status: "ACTIVE",
    departmentName: "Sales",
    managerEmail: "boss@example.com",
    jobTitle: null,
    employeeCode: "E1",
    ...overrides,
  };
}

const adminRow = ["admin@example.com", "Admin", "ADMIN", "", "", "", "A1", "ACTIVE"];
const bossRow = ["boss@example.com", "Boss", "MANAGER", "Sales", "", "", "M1", "ACTIVE"];

describe("organisation sheet sync", () => {
  it("EC-U01 creates a new user without sending a welcome email", () => {
    const plan = planOrgSync({
      tabs: sheet([adminRow, bossRow, ["new@example.com", "New", "EMPLOYEE", "Sales", "boss@example.com", "", "E2", "ACTIVE"]]),
      departments: [],
      users: [],
    });
    expect(plan.usersToUpsert.map((row) => row.email)).toContain("new@example.com");
    expect(plan.issues.some((issue) => issue.code === "WELCOME")).toBe(false);
    expect(plan.status).not.toBe("FAILED");
  });

  it("EC-S16 removing a row only warns MISSING_FROM_SHEET", () => {
    const plan = planOrgSync({
      tabs: sheet([adminRow, bossRow]),
      departments: [{ id: "d1", name: "Sales", managerId: null }],
      users: [user({ email: "gone@example.com", employeeCode: "GONE" })],
    });
    expect(plan.issues.some((issue) => issue.code === "MISSING_FROM_SHEET" && issue.rowKey === "gone@example.com")).toBe(true);
    expect(plan.deactivateUserIds).not.toContain("u1");
  });

  it("EC-S17 mass deactivation guard blocks user changes", () => {
    const plan = planOrgSync({
      tabs: sheet([
        adminRow,
        bossRow,
        ["one@example.com", "One", "EMPLOYEE", "Sales", "boss@example.com", "", "E10", "INACTIVE"],
        ["two@example.com", "Two", "EMPLOYEE", "Sales", "boss@example.com", "", "E11", "INACTIVE"],
      ]),
      departments: [{ id: "d1", name: "Sales", managerId: "boss" }],
      users: [
        user({ id: "boss", email: "boss@example.com", role: "MANAGER", employeeCode: "M1", managerEmail: null }),
        user({ id: "admin", email: "admin@example.com", role: "ADMIN", employeeCode: "A1", departmentName: null, managerEmail: null }),
        user({ id: "one", email: "one@example.com", employeeCode: "E10" }),
        user({ id: "two", email: "two@example.com", employeeCode: "E11" }),
      ],
      massDeactivationPct: 25,
    });
    expect(plan.issues.some((issue) => issue.code === "SAFETY_STOP_MASS_DEACTIVATION")).toBe(true);
    expect(plan.applyUsers).toBe(false);
  });

  it("re-running an identical sheet plans no creates or deactivations", () => {
    const existing = [
      user({ id: "admin", email: "admin@example.com", role: "ADMIN", employeeCode: "A1", departmentName: null, managerEmail: null }),
      user({ id: "boss", email: "boss@example.com", role: "MANAGER", employeeCode: "M1", managerEmail: null }),
    ];
    const plan = planOrgSync({
      tabs: sheet([adminRow, bossRow]),
      departments: [{ id: "d1", name: "Sales", managerId: "boss" }],
      users: existing,
    });
    expect(plan.summary.Users.created).toBe(0);
    expect(plan.deactivateUserIds).toEqual([]);
  });

  it("EC-S01 missing header skips the tab and leaves the run partial", () => {
    const plan = planOrgSync({
      tabs: {
        Departments: [["name", "managerEmail"], ["Sales", "boss@example.com"]],
        Users: [["email", "name", "role", "status"]],
      },
      departments: [],
      users: [],
    });
    expect(plan.issues.some((issue) => issue.code === "TAB_HEADER_MISSING")).toBe(true);
    expect(plan.status).toBe("PARTIAL");
    expect(plan.applyUsers).toBe(false);
    expect(plan.applyDepartments).toBe(true);
  });

  it("EC-S02 empty tab with records raises SAFETY_STOP_EMPTY", () => {
    const plan = planOrgSync({
      tabs: { Departments: [["name", "managerEmail"]], Users: [headers, adminRow, bossRow] },
      departments: [{ id: "d1", name: "Sales", managerId: null }],
      users: [],
    });
    expect(plan.issues.some((issue) => issue.code === "SAFETY_STOP_EMPTY" && issue.tab === "Departments")).toBe(true);
  });

  it("EC-S08 duplicate email keeps the first row", () => {
    const plan = planOrgSync({
      tabs: sheet([
        adminRow,
        bossRow,
        ["dup@example.com", "First", "EMPLOYEE", "Sales", "boss@example.com", "", "D1", "ACTIVE"],
        ["dup@example.com", "Second", "EMPLOYEE", "Sales", "boss@example.com", "", "D2", "ACTIVE"],
      ]),
      departments: [],
      users: [],
    });
    expect(plan.issues.some((issue) => issue.code === "DUPLICATE_KEY")).toBe(true);
    expect(plan.usersToUpsert.filter((row) => row.email === "dup@example.com")).toHaveLength(1);
    expect(plan.usersToUpsert.find((row) => row.email === "dup@example.com")?.name).toBe("First");
  });

  it("EC-S09 extra columns are ignored", () => {
    const plan = planOrgSync({
      tabs: {
        Departments: [["name", "managerEmail", "notes"], ["Sales", "boss@example.com", "ignore me"]],
        Users: [[...headers, "notes"], [...adminRow, "note"], [...bossRow, "note"]],
      },
      departments: [],
      users: [],
    });
    expect(plan.issues.filter((issue) => issue.severity === "ERROR")).toEqual([]);
  });

  it("EC-S10 column order does not matter", () => {
    const plan = planOrgSync({
      tabs: {
        Departments: [["managerEmail", "name"], ["boss@example.com", "Sales"]],
        Users: [["status", "role", "email", "name", "managerEmail", "department"], ["ACTIVE", "ADMIN", "admin@example.com", "Admin", "", ""], ["ACTIVE", "MANAGER", "boss@example.com", "Boss", "", "Sales"]],
      },
      departments: [],
      users: [],
    });
    expect(plan.usersToUpsert.map((row) => row.email).sort()).toEqual(["admin@example.com", "boss@example.com"]);
  });

  it("EC-S11 trims cells and lowercases emails", () => {
    const plan = planOrgSync({
      tabs: {
        Departments: [["name", "managerEmail"], [" Sales ", " BOSS@example.com "]],
        Users: [headers, [" ADMIN@example.com ", " Admin ", "admin", "", "", "", "A1", "active"], [" BOSS@example.com ", "Boss", "manager", "Sales", "", "", "M1", "Active"]],
      },
      departments: [],
      users: [],
    });
    expect(plan.usersToUpsert.map((row) => row.email)).toContain("admin@example.com");
    expect(plan.usersToUpsert.map((row) => row.email)).toContain("boss@example.com");
  });

  it("EC-S18 no active admin stops the sync and changes nothing", () => {
    const plan = planOrgSync({
      tabs: sheet([["admin@example.com", "Admin", "ADMIN", "", "", "", "A1", "INACTIVE"], bossRow]),
      departments: [],
      users: [user({ id: "admin", email: "admin@example.com", role: "ADMIN", employeeCode: "A1" })],
    });
    expect(plan.aborted).toBe(true);
    expect(plan.issues.some((issue) => issue.code === "SAFETY_STOP_NO_ADMIN")).toBe(true);
    expect(plan.usersToUpsert).toEqual([]);
  });

  it("EC-U03 employee code updates the email in place", () => {
    const plan = planOrgSync({
      tabs: sheet([adminRow, bossRow, ["new@example.com", "Person", "EMPLOYEE", "Sales", "boss@example.com", "", "E1", "ACTIVE"]]),
      departments: [{ id: "d1", name: "Sales", managerId: null }],
      users: [user(), user({ id: "admin", email: "admin@example.com", role: "ADMIN", employeeCode: "A1", departmentName: null, managerEmail: null }), user({ id: "boss", email: "boss@example.com", role: "MANAGER", employeeCode: "M1", managerEmail: null })],
    });
    const updated = plan.usersToUpsert.find((row) => row.employeeCode === "E1");
    expect(updated?.existingId).toBe("u1");
    expect(updated?.email).toBe("new@example.com");
    expect(plan.issues.some((issue) => issue.code === "USER_EMAIL_CHANGED")).toBe(true);
  });

  it("EC-U03 same email with a different code is EMPLOYEE_CODE_MISMATCH", () => {
    const plan = planOrgSync({
      tabs: sheet([adminRow, bossRow, ["person@example.com", "Person", "EMPLOYEE", "Sales", "boss@example.com", "", "OTHER", "ACTIVE"]]),
      departments: [{ id: "d1", name: "Sales", managerId: null }],
      users: [user(), user({ id: "admin", email: "admin@example.com", role: "ADMIN", employeeCode: "A1", departmentName: null, managerEmail: null }), user({ id: "boss", email: "boss@example.com", role: "MANAGER", employeeCode: "M1", managerEmail: null })],
    });
    expect(plan.issues.some((issue) => issue.code === "EMPLOYEE_CODE_MISMATCH")).toBe(true);
    expect(plan.usersToUpsert.some((row) => row.employeeCode === "OTHER")).toBe(false);
  });

  it("EC-U04 duplicate employee code is DUPLICATE_KEY", () => {
    const plan = planOrgSync({
      tabs: sheet([
        adminRow,
        bossRow,
        ["one@example.com", "One", "EMPLOYEE", "Sales", "boss@example.com", "", "SAME", "ACTIVE"],
        ["two@example.com", "Two", "EMPLOYEE", "Sales", "boss@example.com", "", "SAME", "ACTIVE"],
      ]),
      departments: [],
      users: [],
    });
    expect(plan.issues.some((issue) => issue.code === "DUPLICATE_KEY")).toBe(true);
  });

  it("EC-U05 unknown department and manager are rejected", () => {
    const unknownDept = planOrgSync({
      tabs: sheet([adminRow, bossRow, ["e@example.com", "E", "EMPLOYEE", "Missing", "boss@example.com", "", "E9", "ACTIVE"]]),
      departments: [],
      users: [],
    });
    expect(unknownDept.issues.some((issue) => issue.code === "UNKNOWN_DEPARTMENT")).toBe(true);

    const unknownManager = planOrgSync({
      tabs: sheet([adminRow, bossRow, ["e@example.com", "E", "EMPLOYEE", "Sales", "nobody@example.com", "", "E9", "ACTIVE"]]),
      departments: [],
      users: [],
    });
    expect(unknownManager.issues.some((issue) => issue.code === "UNKNOWN_MANAGER")).toBe(true);
  });

  it("EC-U06 inactive manager with reports is MANAGER_HAS_REPORTS", () => {
    const plan = planOrgSync({
      tabs: sheet([
        adminRow,
        ["boss@example.com", "Boss", "MANAGER", "Sales", "", "", "M1", "INACTIVE"],
        ["e@example.com", "E", "EMPLOYEE", "Sales", "boss@example.com", "", "E9", "ACTIVE"],
      ]),
      departments: [],
      users: [],
    });
    expect(plan.issues.some((issue) => issue.code === "MANAGER_HAS_REPORTS")).toBe(true);
    expect(plan.usersToUpsert.some((row) => row.email === "boss@example.com")).toBe(false);
  });

  it("EC-U07 inactive department head is DEPARTMENT_NEEDS_HEAD", () => {
    const plan = planOrgSync({
      tabs: sheet(
        [adminRow, ["boss@example.com", "Boss", "MANAGER", "Sales", "", "", "M1", "INACTIVE"]],
        [["name", "managerEmail"], ["Sales", "boss@example.com"]],
      ),
      departments: [],
      users: [],
    });
    expect(plan.issues.some((issue) => issue.code === "DEPARTMENT_NEEDS_HEAD")).toBe(true);
  });

  it("EC-U08 transfer changes the user's department and does not invent scores", () => {
    const plan = planOrgSync({
      tabs: {
        Departments: [["name", "managerEmail"], ["Sales", "boss@example.com"], ["Support", "boss@example.com"]],
        Users: [headers, adminRow, bossRow, ["person@example.com", "Person", "EMPLOYEE", "Support", "boss@example.com", "", "E1", "ACTIVE"]],
      },
      departments: [
        { id: "d1", name: "Sales", managerId: null },
        { id: "d2", name: "Support", managerId: null },
      ],
      users: [user(), user({ id: "admin", email: "admin@example.com", role: "ADMIN", employeeCode: "A1", departmentName: null, managerEmail: null }), user({ id: "boss", email: "boss@example.com", role: "MANAGER", employeeCode: "M1", managerEmail: null })],
    });
    expect(plan.usersToUpsert.find((row) => row.employeeCode === "E1")?.departmentName).toBe("Support");
    expect(JSON.stringify(plan)).not.toContain("KpiScore");
  });

  it("EC-U10 reactivation is planned without restoring assignments", () => {
    const plan = planOrgSync({
      tabs: sheet([adminRow, bossRow, ["person@example.com", "Person", "EMPLOYEE", "Sales", "boss@example.com", "", "E1", "ACTIVE"]]),
      departments: [{ id: "d1", name: "Sales", managerId: null }],
      users: [user({ status: "INACTIVE" }), user({ id: "admin", email: "admin@example.com", role: "ADMIN", employeeCode: "A1", departmentName: null, managerEmail: null }), user({ id: "boss", email: "boss@example.com", role: "MANAGER", employeeCode: "M1", managerEmail: null })],
    });
    expect(plan.usersToUpsert.find((row) => row.email === "person@example.com")?.status).toBe("ACTIVE");
    expect(plan.deactivateUserIds).toEqual([]);
  });

  it("EC-U13 an admin may omit a department", () => {
    const plan = planOrgSync({ tabs: sheet([adminRow, bossRow]), departments: [], users: [] });
    expect(plan.usersToUpsert.find((row) => row.role === "ADMIN")?.departmentName).toBeNull();
  });

  it("EC-U14 an employee may report to an admin", () => {
    const plan = planOrgSync({
      tabs: sheet([
        adminRow,
        ["e@example.com", "E", "EMPLOYEE", "Sales", "admin@example.com", "", "E9", "ACTIVE"],
        bossRow,
      ]),
      departments: [],
      users: [],
    });
    expect(plan.usersToUpsert.some((row) => row.email === "e@example.com")).toBe(true);
    expect(plan.issues.some((issue) => issue.code === "UNKNOWN_MANAGER")).toBe(false);
  });

  it("EC-U16 two people with the same name stay distinct by email", () => {
    const plan = planOrgSync({
      tabs: sheet([
        adminRow,
        bossRow,
        ["a@example.com", "Alex", "EMPLOYEE", "Sales", "boss@example.com", "", "E8", "ACTIVE"],
        ["b@example.com", "Alex", "EMPLOYEE", "Sales", "boss@example.com", "", "E9", "ACTIVE"],
      ]),
      departments: [],
      users: [],
    });
    const alexes = plan.usersToUpsert.filter((row) => row.name === "Alex");
    expect(alexes.map((row) => row.email).sort()).toEqual(["a@example.com", "b@example.com"]);
  });

  it("setting INACTIVE plans a deactivation", () => {
    const plan = planOrgSync({
      tabs: sheet([adminRow, bossRow, ["person@example.com", "Person", "EMPLOYEE", "Sales", "boss@example.com", "", "E1", "INACTIVE"]]),
      departments: [{ id: "d1", name: "Sales", managerId: null }],
      users: [
        user(),
        user({ id: "admin", email: "admin@example.com", role: "ADMIN", employeeCode: "A1", departmentName: null, managerEmail: null }),
        user({ id: "boss", email: "boss@example.com", role: "MANAGER", employeeCode: "M1", managerEmail: null }),
        user({ id: "other", email: "other@example.com", employeeCode: "E99", role: "EMPLOYEE" }),
      ],
      massDeactivationPct: 90,
    });
    expect(plan.deactivateUserIds).toContain("u1");
  });

  it("EC-S04 cron path is reachable without a user session", () => {
    expect(routeDecision({ pathname: "/api/cron/sync", role: null })).toBe("allow");
  });

  it("EC-S22 reads organisation tabs in one batch", () => {
    expect(SHEETS_READONLY_SCOPE).toBe("https://www.googleapis.com/auth/spreadsheets.readonly");
    const request = buildBatchGetRequest("sheet-id");
    expect(request.ranges).toEqual([
      "Departments",
      "Users",
      "KPIs",
      "Courses",
      "CourseContent",
      "QuizQuestions",
      "KpiCourseLinks",
      "KpiExclusions",
      "Actuals",
    ]);
    expect(request.valueRenderOption).toBe("UNFORMATTED_VALUE");
  });

  it("EC-S21 stale sync is visible after three intervals", () => {
    const now = new Date("2026-12-16T12:00:00Z");
    expect(syncIsStale(new Date("2026-12-16T11:00:00Z"), 10, now)).toBe(true);
    expect(syncIsStale(new Date("2026-12-16T11:40:00Z"), 10, now)).toBe(false);
  });
});
