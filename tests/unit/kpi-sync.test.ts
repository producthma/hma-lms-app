import { describe, expect, it } from "vitest";

import * as scoreRoutes from "@/app/api/scores/route";
import { canViewUser } from "@/server/policies/access";

describe("KPI scores", () => {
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
