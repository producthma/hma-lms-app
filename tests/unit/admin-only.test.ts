import { describe, expect, it } from "vitest";

import { formatSyncedAt } from "@/lib/format-sync";
import { navFor } from "@/lib/nav";
import { homeFor, landingPath } from "@/server/auth/home";
import { routeDecision } from "@/server/auth/routeAccess";

describe("admin-only role", () => {
  it("ADMIN login lands on /admin", () => {
    expect(homeFor("ADMIN")).toBe("/admin");
    expect(landingPath("ADMIN")).toBe("/admin");
    expect(landingPath("ADMIN", "/dashboard")).toBe("/admin");
  });

  it("admin menu has no My KPIs, My Training, Library, Team Dashboard or Team", () => {
    const labels = navFor("ADMIN").map((item) => item.label);
    expect(labels).toEqual([
      "Org Dashboard",
      "Users",
      "Departments",
      "KPIs",
      "Results",
      "Courses",
      "Assignments",
      "Reviews",
      "Sync",
      "Reports",
      "Settings",
      "Audit Log",
      "Notifications",
    ]);
    expect(labels).not.toContain("My KPIs");
    expect(labels).not.toContain("My Training");
    expect(labels).not.toContain("Library");
    expect(labels).not.toContain("Team Dashboard");
    expect(labels).not.toContain("Team");
    expect(labels).not.toContain("Dashboard");
  });

  it("opening an employee-only page redirects to /admin", () => {
    for (const pathname of [
      "/dashboard",
      "/kpis",
      "/kpis/kpi-1",
      "/training",
      "/training/assignment-1",
      "/library",
      "/library/course-1",
      "/assessments/attempt-1",
      "/manager",
      "/manager/team",
    ]) {
      expect(routeDecision({ pathname, role: "ADMIN" })).toBe("forbidden");
    }
    expect(homeFor("ADMIN")).toBe("/admin");
    expect(routeDecision({ pathname: "/notifications", role: "ADMIN" })).toBe("allow");
    expect(routeDecision({ pathname: "/admin/kpis", role: "ADMIN" })).toBe("allow");
  });

  it("managers and employees are unaffected", () => {
    expect(homeFor("EMPLOYEE")).toBe("/dashboard");
    expect(homeFor("MANAGER")).toBe("/manager");
    expect(landingPath("EMPLOYEE")).toBe("/dashboard");
    expect(landingPath("MANAGER")).toBe("/manager");
    expect(routeDecision({ pathname: "/dashboard", role: "EMPLOYEE" })).toBe("allow");
    expect(routeDecision({ pathname: "/kpis", role: "EMPLOYEE" })).toBe("allow");
    expect(routeDecision({ pathname: "/training", role: "MANAGER" })).toBe("allow");
    expect(routeDecision({ pathname: "/library", role: "MANAGER" })).toBe("allow");
    expect(routeDecision({ pathname: "/manager", role: "MANAGER" })).toBe("allow");
    expect(routeDecision({ pathname: "/manager/team", role: "EMPLOYEE" })).toBe("forbidden");
    expect(navFor("EMPLOYEE").map((item) => item.label)).toEqual([
      "Dashboard",
      "My KPIs",
      "My Training",
      "Library",
      "Notifications",
    ]);
    expect(navFor("MANAGER").map((item) => item.label)).toEqual([
      "Dashboard",
      "My KPIs",
      "My Training",
      "Library",
      "Notifications",
      "Team Dashboard",
      "Team",
      "KPIs",
      "Results",
      "Assignments",
      "Reviews",
    ]);
  });

  it("formats sync times in Asia/Kolkata", () => {
    expect(formatSyncedAt("2026-12-23T09:53:31.374Z", "Asia/Kolkata")).toMatch(/23 Dec 2026/);
    expect(formatSyncedAt("2026-12-23T09:53:31.374Z", "Asia/Kolkata")).not.toContain("T09:53");
  });
});
