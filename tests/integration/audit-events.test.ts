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
  "SCORE_RECORDED",
  "SCORE_CORRECTED",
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

  it("writes every current BUSINESS_RULES section 13 event when its action runs", async () => {
    const { createDepartment } = await import("@/server/services/department.service");
    const { createUser, deactivateUser, reactivateUser, updateUser } = await import("@/server/services/user.service");
    const { createKpi, linkKpiCourse } = await import("@/server/services/kpi.service");
    const { createCourse, addCourseContent, saveCourseAssessment, updateCourse } = await import("@/server/services/course.service");
    const { confirmResult } = await import("@/server/services/result.service");
    const { assignTraining, removeAssignment, resetAttempts, updateAssignment } = await import("@/server/services/assignment.service");
    const { gradeSubmission } = await import("@/server/services/attempt.service");
    const { updateSetting } = await import("@/server/services/settings.service");
    const { runSync } = await import("@/server/services/sheetSync/runSync");

    const adminUser = await prisma.user.create({
      data: { email: `admin-${stamp}@example.com`, name: "Admin", role: "ADMIN", status: "ACTIVE" },
    });
    const actor = { id: adminUser.id, role: "ADMIN" as const, departmentId: null };
    const sales = await createDepartment(actor, { name: `Sales ${stamp}` });
    const support = await createDepartment(actor, { name: `Support ${stamp}` });
    const manager = await createUser(actor, {
      name: "Manager",
      email: `mgr-${stamp}@example.com`,
      role: "MANAGER",
      departmentId: sales.id,
      managerId: null,
      jobTitle: "Lead",
      employeeCode: `M-${stamp}`,
    });
    const supportManager = await createUser(actor, {
      name: "Support Manager",
      email: `smgr-${stamp}@example.com`,
      role: "MANAGER",
      departmentId: support.id,
      managerId: null,
      jobTitle: "Lead",
      employeeCode: `SM-${stamp}`,
    });
    const employee = await createUser(actor, {
      name: "Employee",
      email: `emp-${stamp}@example.com`,
      role: "EMPLOYEE",
      departmentId: sales.id,
      managerId: manager.id,
      jobTitle: "Rep",
      employeeCode: `E-${stamp}`,
    });

    const kpi = await createKpi(actor, {
      departmentId: sales.id,
      name: `Calls ${stamp}`,
      unit: "count",
      direction: "HIGHER_IS_BETTER",
      target: 100,
      thresholdPct: 80,
      frequency: "MONTHLY",
    });
    const course = await createCourse(actor, {
      courseCode: `C-${stamp}`,
      title: "Course",
      category: "Sales",
      durationMinutes: 30,
    });
    await addCourseContent(actor, course.id, {
      type: "LINK",
      title: "Guide",
      url: "https://example.com/guide",
    });
    await saveCourseAssessment(actor, course.id, { type: "SUBMISSION", maxAttempts: 3 });
    await updateCourse(actor, course.id, { status: "PUBLISHED" });
    await linkKpiCourse(actor, kpi.id, { courseId: course.id });

    await confirmResult(actor, {
      userId: employee.id,
      kpiId: kpi.id,
      cycleKey: "2026-11",
      value: 90,
    });
    await confirmResult(actor, {
      userId: employee.id,
      kpiId: kpi.id,
      cycleKey: "2026-11",
      value: 40,
    });

    const before = {
      departments: await prisma.department.count(),
      users: await prisma.user.count(),
      kpis: await prisma.kpi.count(),
      courses: await prisma.course.count(),
      scores: await prisma.kpiScore.count(),
      assignments: await prisma.assignment.count(),
    };
    await expect(runSync({ trigger: "MANUAL", actorId: adminUser.id })).resolves.toEqual({ stopped: true });
    expect(await prisma.department.count()).toBe(before.departments);
    expect(await prisma.user.count()).toBe(before.users);
    expect(await prisma.kpi.count()).toBe(before.kpis);
    expect(await prisma.course.count()).toBe(before.courses);
    expect(await prisma.kpiScore.count()).toBe(before.scores);
    expect(await prisma.assignment.count()).toBe(before.assignments);

    const renamed = `emp2-${stamp}@example.com`;
    await updateUser(actor, employee.id, { email: renamed });
    await updateUser(actor, employee.id, {
      role: "MANAGER",
      departmentId: support.id,
      managerId: null,
    });
    await deactivateUser(actor, employee.id);
    await reactivateUser(actor, employee.id);
    void supportManager;

    const learner = await createUser(actor, {
      name: "Learner",
      email: `keep1-${stamp}@example.com`,
      role: "EMPLOYEE",
      departmentId: sales.id,
      managerId: manager.id,
      employeeCode: `K1-${stamp}`,
    });
    const manualCourse = await createCourse(actor, {
      courseCode: `M-${stamp}`,
      title: "Manual course",
      category: "Sales",
    });
    await addCourseContent(actor, manualCourse.id, {
      type: "LINK",
      title: "Notes",
      url: "https://example.com/notes",
    });
    await saveCourseAssessment(actor, manualCourse.id, { type: "SUBMISSION", maxAttempts: 3 });
    await updateCourse(actor, manualCourse.id, { status: "PUBLISHED" });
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
    await gradeSubmission(actor, attempt.id, 80, "Good");
    await updateSetting(actor, "passPct", 75);
  });

  for (const action of events) {
    it(`${action} appears after its action runs`, async () => {
      const row = await prisma.auditLog.findFirst({ where: { action, createdAt: { gte: startedAt } } });
      expect(row, action).not.toBeNull();
    });
  }
});
