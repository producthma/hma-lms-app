import { PrismaClient } from "@prisma/client";
import { afterAll, describe, expect, it } from "vitest";

const testUrl = dedicatedTestUrl();
if (testUrl) {
  process.env.DATABASE_URL = testUrl;
}

function dedicatedTestUrl(): string {
  const raw = process.env.DATABASE_URL_TEST?.trim() ?? "";
  if (!raw) {
    return "";
  }
  const url = new URL(raw);
  if (url.hostname !== "localhost" && url.hostname !== "127.0.0.1") {
    throw new Error("Permission tests only use a local test database");
  }
  if (url.pathname === "/kpi_training" || url.pathname === "/") {
    url.pathname = "/kpi_training_test";
  }
  return url.toString();
}

describe("permission matrix against services", () => {
  if (!testUrl) {
    it.skip("DATABASE_URL_TEST is not set, so the permission matrix is skipped", () => {});
    return;
  }

  const prisma = new PrismaClient({ datasources: { db: { url: testUrl } } });
  const stamp = `perm-${Date.now()}`;

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it("denies employees and managers the admin services and hides another team", async () => {
    const department = await prisma.department.create({ data: { name: `Perm ${stamp}` } });
    const admin = await prisma.user.create({ data: { email: `admin-${stamp}@example.com`, name: "Admin", role: "ADMIN", status: "ACTIVE" } });
    const manager = await prisma.user.create({ data: { email: `mgr-${stamp}@example.com`, name: "Manager", role: "MANAGER", status: "ACTIVE", departmentId: department.id } });
    const other = await prisma.user.create({ data: { email: `other-${stamp}@example.com`, name: "Other", role: "MANAGER", status: "ACTIVE", departmentId: department.id } });
    const employee = await prisma.user.create({ data: { email: `emp-${stamp}@example.com`, name: "Employee", role: "EMPLOYEE", status: "ACTIVE", departmentId: department.id, managerId: manager.id } });
    const outsider = await prisma.user.create({ data: { email: `out-${stamp}@example.com`, name: "Outsider", role: "EMPLOYEE", status: "ACTIVE", departmentId: department.id, managerId: other.id } });

    const employeeActor = { id: employee.id, role: "EMPLOYEE" as const, departmentId: department.id };
    const managerActor = { id: manager.id, role: "MANAGER" as const, departmentId: department.id };
    const adminActor = { id: admin.id, role: "ADMIN" as const, departmentId: null };

    const { listSettings } = await import("@/server/services/settings.service");
    const { listAuditLog } = await import("@/server/services/auditQuery.service");
    const { buildReport } = await import("@/server/services/report.service");
    const { adminDashboard, managerDashboard } = await import("@/server/services/dashboard.service");
    const { getUser } = await import("@/server/services/user.service");

    await expect(listSettings(employeeActor)).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(listSettings(managerActor)).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(listAuditLog(employeeActor, {})).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(buildReport(managerActor, "impact", {})).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(adminDashboard(employeeActor, {})).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(managerDashboard(employeeActor, {})).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(getUser(employeeActor, outsider.id)).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(getUser(managerActor, outsider.id)).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(getUser(managerActor, employee.id)).resolves.toMatchObject({ id: employee.id });
    await expect(listSettings(adminActor)).resolves.toEqual(expect.any(Array));
  });
});
