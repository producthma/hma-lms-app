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
    throw new Error("Email test checks only use a local test database");
  }
  if (url.pathname === "/kpi_training" || url.pathname === "/") {
    url.pathname = "/kpi_training_test";
  }
  return url.toString();
}

describe("admin test email", () => {
  if (!testUrl) {
    it.skip("DATABASE_URL_TEST is not set, so the admin test email checks are skipped", () => {});
    return;
  }

  const prisma = new PrismaClient({ datasources: { db: { url: testUrl } } });
  const stamp = `mail-${Date.now()}`;

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it("refuses employees and managers and rate-limits an admin", async () => {
    const department = await prisma.department.create({ data: { name: `Mail ${stamp}` } });
    const admin = await prisma.user.create({
      data: { email: `admin-${stamp}@example.com`, name: "Admin", role: "ADMIN", status: "ACTIVE" },
    });
    const manager = await prisma.user.create({
      data: { email: `mgr-${stamp}@example.com`, name: "Manager", role: "MANAGER", status: "ACTIVE", departmentId: department.id },
    });
    const employee = await prisma.user.create({
      data: { email: `emp-${stamp}@example.com`, name: "Employee", role: "EMPLOYEE", status: "ACTIVE", departmentId: department.id, managerId: manager.id },
    });

    const { sendTestEmail, TEST_EMAIL_ACTION, TEST_EMAIL_LIMIT } = await import("@/server/services/emailTest.service");
    const employeeActor = { id: employee.id, role: "EMPLOYEE" as const, departmentId: department.id };
    const managerActor = { id: manager.id, role: "MANAGER" as const, departmentId: department.id };
    const adminActor = { id: admin.id, role: "ADMIN" as const, departmentId: null };

    await expect(sendTestEmail(employeeActor, { to: "qa@example.com" })).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(sendTestEmail(managerActor, { to: "qa@example.com" })).rejects.toMatchObject({ code: "FORBIDDEN" });

    const previousHost = process.env.SMTP_HOST;
    const previousEnv = process.env.APP_ENV;
    delete process.env.SMTP_HOST;
    process.env.APP_ENV = "staging";
    process.env.SMTP_FROM = "HMA Training <noreply@example.com>";

    try {
      for (let attempt = 0; attempt < TEST_EMAIL_LIMIT; attempt += 1) {
        await expect(sendTestEmail(adminActor, { to: "qa@example.com" })).rejects.toMatchObject({
          code: "BUSINESS_RULE",
          message: "SMTP is not configured",
        });
      }
      await expect(sendTestEmail(adminActor, { to: "qa@example.com" })).rejects.toMatchObject({
        code: "RATE_LIMITED",
      });
    } finally {
      if (previousHost === undefined) {
        delete process.env.SMTP_HOST;
      } else {
        process.env.SMTP_HOST = previousHost;
      }
      if (previousEnv === undefined) {
        delete process.env.APP_ENV;
      } else {
        process.env.APP_ENV = previousEnv;
      }
    }

    const audits = await prisma.auditLog.findMany({
      where: { actorId: admin.id, action: TEST_EMAIL_ACTION },
      orderBy: { createdAt: "asc" },
    });
    expect(audits).toHaveLength(TEST_EMAIL_LIMIT);
    expect(audits[0]?.entityId).toBe("qa@example.com");
    expect(audits[0]?.after).toMatchObject({ recipient: "qa@example.com", result: "failed" });
    expect(JSON.stringify(audits)).not.toContain("SMTP_PASS");
  });
});
