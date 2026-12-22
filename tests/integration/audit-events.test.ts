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
    throw new Error("Audit integration tests only use a local test database");
  }
  if (url.pathname === "/kpi_training" || url.pathname === "/") {
    url.pathname = "/kpi_training_test";
  }
  if (process.env.DATABASE_URL && url.toString() === process.env.DATABASE_URL && process.env.DATABASE_URL_TEST === process.env.DATABASE_URL) {
    throw new Error("DATABASE_URL_TEST must not be the same as DATABASE_URL");
  }
  return url.toString();
}

const events = [
  "SCORE_CHANGED_BY_SYNC",
  "KPI_CREATED_BY_SYNC",
  "KPI_UPDATED_BY_SYNC",
  "COURSE_PUBLISHED_BY_SYNC",
  "ASSIGNMENT_CREATED_MANUAL",
  "ASSIGNMENT_AUTO_CREATED",
  "ASSIGNMENT_UPDATED",
  "ASSIGNMENT_REMOVED",
  "ATTEMPTS_RESET",
  "SUBMISSION_GRADED",
  "USER_CREATED",
  "USER_DEACTIVATED",
  "USER_REACTIVATED",
  "USER_TRANSFERRED",
  "USER_EMAIL_CHANGED",
  "ROLE_CHANGED",
  "SETTING_CHANGED",
  "SYNC_RUN",
  "SYNC_FORCED",
] as const;

describe("audit events are written when triggered", () => {
  if (!testUrl) {
    for (const action of events) {
      it.skip(`${action} is skipped because DATABASE_URL_TEST is not set`, () => {});
    }
    return;
  }

  const prisma = new PrismaClient({ datasources: { db: { url: testUrl } } });
  const stamp = `audit-${Date.now()}`;
  const startedAt = new Date();

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it("writes every BUSINESS_RULES section 13 event when its action runs", async () => {
    const sales = `Sales ${stamp}`;
    const support = `Support ${stamp}`;
    const adminEmail = `admin-${stamp}@example.com`;
    const managerEmail = `mgr-${stamp}@example.com`;
    const supportManagerEmail = `smgr-${stamp}@example.com`;
    const employeeEmail = `emp-${stamp}@example.com`;
    const reader = sheetReader({
      sales,
      support,
      adminEmail,
      managerEmail,
      supportManagerEmail,
      employeeEmail,
      employeeRole: "EMPLOYEE",
      employeeStatus: "ACTIVE",
      employeeDept: sales,
      kpiTarget: "100",
      actual: "90",
    });

    const { runSync } = await import("@/server/services/sheetSync/runSync");
    await runSync({ trigger: "MANUAL", reader, now: new Date("2026-12-15T00:00:00.000Z") });

    const admin = await prisma.user.findUniqueOrThrow({ where: { email: adminEmail } });
    const employee = await prisma.user.findUniqueOrThrow({ where: { email: employeeEmail } });
    const course = await prisma.course.findFirstOrThrow({ where: { courseCode: `C-${stamp}` } });
    const actor = { id: admin.id, role: "ADMIN" as const, departmentId: null };

    await runSync({
      trigger: "MANUAL",
      actorId: admin.id,
      reader: sheetReader({
        sales,
        support,
        adminEmail,
        managerEmail,
        supportManagerEmail,
        employeeEmail,
        employeeRole: "EMPLOYEE",
        employeeStatus: "ACTIVE",
        employeeDept: sales,
        kpiTarget: "120",
        actual: "40",
      }),
      now: new Date("2026-12-15T00:00:00.000Z"),
    });

    const renamed = `emp2-${stamp}@example.com`;
    await runSync({
      trigger: "MANUAL",
      actorId: admin.id,
      reader: sheetReader({
        sales,
        support,
        adminEmail,
        managerEmail,
        supportManagerEmail,
        employeeEmail: renamed,
        employeeCode: `E-${stamp}`,
        employeeRole: "MANAGER",
        employeeStatus: "ACTIVE",
        employeeDept: support,
        kpiTarget: "120",
        actual: "40",
      }),
      now: new Date("2026-12-15T00:00:00.000Z"),
    });

    await runSync({
      trigger: "MANUAL",
      actorId: admin.id,
      reader: sheetReader({
        sales,
        support,
        adminEmail,
        managerEmail,
        supportManagerEmail,
        employeeEmail: renamed,
        employeeCode: `E-${stamp}`,
        employeeRole: "MANAGER",
        employeeStatus: "INACTIVE",
        employeeDept: support,
        kpiTarget: "120",
        actual: "40",
      }),
      now: new Date("2026-12-15T00:00:00.000Z"),
    });

    await runSync({
      trigger: "MANUAL",
      actorId: admin.id,
      force: true,
      reader: sheetReader({
        sales,
        support,
        adminEmail,
        managerEmail,
        supportManagerEmail,
        employeeEmail: renamed,
        employeeCode: `E-${stamp}`,
        employeeRole: "MANAGER",
        employeeStatus: "ACTIVE",
        employeeDept: support,
        kpiTarget: "120",
        actual: "40",
      }),
      now: new Date("2026-12-15T00:00:00.000Z"),
    });

    const learner = await prisma.user.findUniqueOrThrow({ where: { email: `keep1-${stamp}@example.com` } });
    const manualCourse = await prisma.course.create({
      data: { courseCode: `M-${stamp}`, title: "Manual course", category: "Sales", status: "PUBLISHED" },
    });
    await prisma.assessment.create({
      data: { courseId: manualCourse.id, type: "SUBMISSION", maxAttempts: 3 },
    });
    const { assignTraining, removeAssignment, resetAttempts, updateAssignment } = await import("@/server/services/assignment.service");
    const created = await assignTraining(actor, { userId: learner.id, courseId: manualCourse.id });
    await updateAssignment(actor, created.id, { mandatory: false });
    await prisma.assignment.update({ where: { id: created.id }, data: { status: "FAILED", attemptsUsed: 3 } });
    await resetAttempts(actor, created.id);
    await removeAssignment(actor, created.id, "No longer needed");

    const graded = await assignTraining(actor, { userId: learner.id, courseId: manualCourse.id });
    const attempt = await prisma.assessmentAttempt.create({
      data: { assignmentId: graded.id, attemptNo: 1, passPctAtStart: 70, status: "SUBMITTED", submittedAt: new Date() },
    });
    await prisma.assignment.update({ where: { id: graded.id }, data: { status: "PENDING_REVIEW", attemptsUsed: 1 } });
    const { gradeSubmission } = await import("@/server/services/attempt.service");
    await gradeSubmission(actor, attempt.id, 80, "Good");

    const { updateSetting } = await import("@/server/services/settings.service");
    await updateSetting(actor, "passPct", 75);

    expect(employee.id).toBeTruthy();
    expect(course.id).toBeTruthy();
  });

  for (const action of events) {
    it(`${action} appears after its action runs`, async () => {
      const row = await prisma.auditLog.findFirst({ where: { action, createdAt: { gte: startedAt } } });
      expect(row, action).not.toBeNull();
    });
  }
});

function sheetReader(input: {
  sales: string;
  support: string;
  adminEmail: string;
  managerEmail: string;
  supportManagerEmail: string;
  employeeEmail: string;
  employeeCode?: string;
  employeeRole: string;
  employeeStatus: string;
  employeeDept: string;
  kpiTarget: string;
  actual: string;
}) {
  const stamp = input.sales.replace("Sales ", "");
  return {
    async readTabs() {
      return {
        Departments: [
          ["name", "managerEmail"],
          [input.sales, input.managerEmail],
          [input.support, input.supportManagerEmail],
        ],
        Users: [
          ["email", "name", "role", "department", "managerEmail", "jobTitle", "employeeCode", "status"],
          [input.adminEmail, "Admin", "ADMIN", "", "", "", `A-${stamp}`, "ACTIVE"],
          [input.managerEmail, "Manager", "MANAGER", input.sales, "", "", `M-${stamp}`, "ACTIVE"],
          [input.supportManagerEmail, "Support Manager", "MANAGER", input.support, "", "", `SM-${stamp}`, "ACTIVE"],
          [input.employeeEmail, "Employee", input.employeeRole, input.employeeDept, input.managerEmail, "", input.employeeCode ?? `E-${stamp}`, input.employeeStatus],
          [`keep1-${stamp}@example.com`, "Keep 1", "EMPLOYEE", input.sales, input.managerEmail, "", `K1-${stamp}`, "ACTIVE"],
          [`keep2-${stamp}@example.com`, "Keep 2", "EMPLOYEE", input.sales, input.managerEmail, "", `K2-${stamp}`, "ACTIVE"],
          [`keep3-${stamp}@example.com`, "Keep 3", "EMPLOYEE", input.sales, input.managerEmail, "", `K3-${stamp}`, "ACTIVE"],
          [`keep4-${stamp}@example.com`, "Keep 4", "EMPLOYEE", input.sales, input.managerEmail, "", `K4-${stamp}`, "ACTIVE"],
        ],
        KPIs: [
          ["department", "kpiname", "unit", "direction", "target", "thresholdpct", "frequency", "status"],
          [input.sales, `Calls ${stamp}`, "count", "HIGHER_IS_BETTER", input.kpiTarget, "80", "MONTHLY", "ACTIVE"],
        ],
        Courses: [
          ["coursecode", "title", "category", "status", "assessmenttype", "durationminutes"],
          [`C-${stamp}`, "Course", "Sales", "PUBLISHED", "SUBMISSION", "30"],
        ],
        CourseContent: [
          ["coursecode", "position", "type", "title", "url"],
          [`C-${stamp}`, "1", "LINK", "Guide", "https://example.com/guide"],
        ],
        QuizQuestions: [["coursecode", "questionno", "question", "optiona", "optionb", "correctoption"]],
        KpiCourseLinks: [
          ["department", "kpiname", "coursecode"],
          [input.sales, `Calls ${stamp}`, `C-${stamp}`],
        ],
        KpiExclusions: [["department", "kpiname", "employeeemail"]],
        Actuals: [
          ["employeeemail", "kpiname", "cyclekey", "value", "final", "department"],
          [input.employeeEmail.includes("emp2-") ? input.managerEmail : input.employeeEmail, `Calls ${stamp}`, "2026-11", input.actual, "TRUE", input.sales],
        ],
      };
    },
  };
}
