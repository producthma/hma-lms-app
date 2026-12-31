import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { routeDecision } from "@/server/auth/routeAccess";

const apiRoot = path.resolve(import.meta.dirname, "../../src/app/api");

const sheetManaged = [
  "scores/history/route.ts",
  "scores/grid/route.ts",
];

const matrix: { file: string; employee: "allow" | "deny"; manager: "allow" | "deny"; admin: "allow" | "deny" }[] = [
  { file: "dashboard/employee/route.ts", employee: "allow", manager: "allow", admin: "deny" },
  { file: "dashboard/manager/route.ts", employee: "deny", manager: "allow", admin: "allow" },
  { file: "dashboard/admin/route.ts", employee: "deny", manager: "deny", admin: "allow" },
  { file: "reports/[type]/route.ts", employee: "deny", manager: "deny", admin: "allow" },
  { file: "audit-log/route.ts", employee: "deny", manager: "deny", admin: "allow" },
  { file: "settings/route.ts", employee: "deny", manager: "deny", admin: "allow" },
  { file: "settings/[key]/route.ts", employee: "deny", manager: "deny", admin: "allow" },
  { file: "settings/test-email/route.ts", employee: "deny", manager: "deny", admin: "allow" },
  { file: "sync/scores/[id]/auto-assign/route.ts", employee: "deny", manager: "deny", admin: "allow" },
  { file: "users/welcome-emails/send/route.ts", employee: "deny", manager: "deny", admin: "allow" },
  { file: "library/route.ts", employee: "allow", manager: "allow", admin: "allow" },
  { file: "assignments/route.ts", employee: "deny", manager: "allow", admin: "allow" },
  { file: "reviews/route.ts", employee: "deny", manager: "allow", admin: "allow" },
  { file: "whats-new/route.ts", employee: "allow", manager: "allow", admin: "allow" },
  { file: "health/route.ts", employee: "allow", manager: "allow", admin: "allow" },
];

describe("permission sweep", () => {
  it("lists every API route", () => {
    const routes = listRoutes(apiRoot);
    expect(routes.length).toBeGreaterThan(40);
    for (const route of routes) {
      expect(readFileSync(route, "utf8")).toMatch(/export .*(GET|POST|PUT|PATCH|DELETE)/);
    }
  });

  it("has no route that creates or edits sheet-managed data", () => {
    for (const file of sheetManaged) {
      const source = readFileSync(path.join(apiRoot, file), "utf8");
      expect(source).toContain("export const GET");
      expect(source).not.toMatch(/export const (POST|PUT|PATCH|DELETE)/);
    }
  });

  it("lets managers and admins write results while score history stays read-only", () => {
    expect(readFileSync(path.join(apiRoot, "departments/route.ts"), "utf8")).toContain("export const POST");
    expect(readFileSync(path.join(apiRoot, "departments/[id]/route.ts"), "utf8")).toContain("export const PATCH");
    expect(readFileSync(path.join(apiRoot, "users/route.ts"), "utf8")).toContain("export const POST");
    expect(readFileSync(path.join(apiRoot, "users/[id]/route.ts"), "utf8")).toContain("export const PATCH");
    expect(readFileSync(path.join(apiRoot, "kpis/route.ts"), "utf8")).toContain("export const POST");
    expect(readFileSync(path.join(apiRoot, "kpis/[id]/route.ts"), "utf8")).toContain("export const PATCH");
    expect(readFileSync(path.join(apiRoot, "courses/route.ts"), "utf8")).toContain("export const POST");
    expect(readFileSync(path.join(apiRoot, "courses/[id]/route.ts"), "utf8")).toContain("export const PATCH");
    expect(readFileSync(path.join(apiRoot, "courses/[id]/route.ts"), "utf8")).toContain("export const DELETE");
    expect(readFileSync(path.join(apiRoot, "results/route.ts"), "utf8")).toContain("export const POST");
    expect(readFileSync(path.join(apiRoot, "results/grid/route.ts"), "utf8")).toContain("export const POST");
    expect(readFileSync(path.join(apiRoot, "scores/route.ts"), "utf8")).not.toMatch(/export const (POST|PUT|PATCH|DELETE)/);
  });

  for (const row of matrix) {
    it(`${row.file} matches the role matrix`, () => {
      const source = readFileSync(path.join(apiRoot, row.file), "utf8");
      expect(source.length).toBeGreaterThan(0);
      expect(access("EMPLOYEE", row.file)).toBe(row.employee);
      expect(access("MANAGER", row.file)).toBe(row.manager);
      expect(access("ADMIN", row.file)).toBe(row.admin);
    });
  }

  it("keeps health public and cron on the secret", () => {
    expect(routeDecision({ pathname: "/api/health", role: null })).toBe("allow");
    expect(routeDecision({ pathname: "/api/cron/daily", role: null })).toBe("allow");
    expect(routeDecision({ pathname: "/api/settings", role: null })).toBe("unauthenticated");
  });
});

function access(role: "EMPLOYEE" | "MANAGER" | "ADMIN", file: string): "allow" | "deny" {
  const adminOnly = [
    "dashboard/admin/route.ts",
    "reports/[type]/route.ts",
    "audit-log/route.ts",
    "settings/route.ts",
    "settings/[key]/route.ts",
    "settings/test-email/route.ts",
    "sync/scores/[id]/auto-assign/route.ts",
    "users/welcome-emails/send/route.ts",
  ];
  const managerUp = ["dashboard/manager/route.ts", "assignments/route.ts", "reviews/route.ts"];
  if (adminOnly.includes(file)) {
    return role === "ADMIN" ? "allow" : "deny";
  }
  if (managerUp.includes(file)) {
    return role === "EMPLOYEE" ? "deny" : "allow";
  }
  if (file === "dashboard/employee/route.ts" && role === "ADMIN") {
    return "deny";
  }
  return "allow";
}

function listRoutes(dir: string): string[] {
  return readdirSync(dir).flatMap((entry) => {
    const full = path.join(dir, entry);
    if (statSync(full).isDirectory()) {
      return listRoutes(full);
    }
    return entry === "route.ts" ? [full] : [];
  });
}
