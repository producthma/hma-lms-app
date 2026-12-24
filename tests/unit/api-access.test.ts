import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/server/auth/currentUser", () => ({
  requireUser: vi.fn(),
}));

vi.mock("@/server/lib/db", () => ({
  prisma: {
    user: {
      findUnique: vi.fn(),
      findMany: vi.fn(),
      count: vi.fn(),
    },
    assignment: {
      groupBy: vi.fn(),
    },
    notification: {
      count: vi.fn(),
    },
  },
}));

import { requireUser } from "@/server/auth/currentUser";
import { prisma } from "@/server/lib/db";
import { GET as getUserRoute } from "@/app/api/users/[id]/route";
import { GET as listUsersRoute } from "@/app/api/users/route";
import { GET as employeeDashboardRoute } from "@/app/api/dashboard/employee/route";
import { getUser } from "@/server/services/user.service";

const employee = { id: "employee-a", role: "EMPLOYEE" as const, departmentId: "sales" };
const managerA = { id: "manager-a", role: "MANAGER" as const, departmentId: "sales" };
const admin = { id: "admin", role: "ADMIN" as const, departmentId: null };

describe("API access", () => {
  beforeEach(() => {
    vi.mocked(requireUser).mockReset();
    vi.mocked(prisma.user.findUnique).mockReset();
    vi.mocked(prisma.user.findMany).mockReset();
    vi.mocked(prisma.user.count).mockReset();
  });

  it("employee cannot open the users API", async () => {
    vi.mocked(requireUser).mockResolvedValue(employee);
    const response = await listUsersRoute(
      new Request("http://localhost/api/users"),
      undefined,
    );
    expect(response.status).toBe(403);
    const body: unknown = await response.json();
    expect(body).toMatchObject({ error: { code: "FORBIDDEN" } });
  });

  it("employee cannot read another user's data", async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValue({
      id: "employee-b",
      managerId: "manager-a",
    } as never);

    await expect(getUser(employee, "employee-b")).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
  });

  it("manager cannot read another team's user", async () => {
    vi.mocked(requireUser).mockResolvedValue(managerA);
    vi.mocked(prisma.user.findUnique).mockResolvedValue({
      id: "eng-employee",
      managerId: "manager-b",
    } as never);

    const response = await getUserRoute(
      new Request("http://localhost/api/users/eng-employee"),
      { params: Promise.resolve({ id: "eng-employee" }) },
    );
    expect(response.status).toBe(403);
  });

  it("GET /api/dashboard/employee returns 403 for ADMIN (EC-U13)", async () => {
    vi.mocked(requireUser).mockResolvedValue(admin);
    const response = await employeeDashboardRoute(
      new Request("http://localhost/api/dashboard/employee"),
      undefined,
    );
    expect(response.status).toBe(403);
    const body: unknown = await response.json();
    expect(body).toMatchObject({ error: { code: "FORBIDDEN" } });
  });
});
