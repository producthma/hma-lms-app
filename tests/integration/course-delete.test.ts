import { PrismaClient } from "@prisma/client";
import { afterAll, describe, expect, it } from "vitest";

const testUrl = dedicatedTestUrl();
if (testUrl) {
  process.env.DATABASE_URL = withSingleConnection(testUrl);
}

function dedicatedTestUrl(): string {
  const raw = process.env.DATABASE_URL_TEST?.trim() ?? "";
  if (!raw) {
    return "";
  }
  const url = new URL(raw);
  if (url.hostname !== "localhost" && url.hostname !== "127.0.0.1") {
    throw new Error("Course delete tests only use a local test database");
  }
  if (url.pathname === "/kpi_training" || url.pathname === "/") {
    url.pathname = "/kpi_training_test";
  }
  if (process.env.DATABASE_URL && url.toString() === process.env.DATABASE_URL && process.env.DATABASE_URL_TEST === process.env.DATABASE_URL) {
    throw new Error("DATABASE_URL_TEST must not be the same as DATABASE_URL");
  }
  return url.toString();
}

function withSingleConnection(raw: string): string {
  const url = new URL(raw);
  url.searchParams.set("connection_limit", "1");
  url.searchParams.set("pool_timeout", "5");
  return url.toString();
}

describe("permanent course delete", () => {
  if (!testUrl) {
    it.skip("DATABASE_URL_TEST is not set, so course delete is skipped", () => {});
    return;
  }

  const prisma = new PrismaClient({ datasources: { db: { url: testUrl } } });
  const stamp = `cdel-${Date.now()}`;

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it("lets an admin delete an unused course and writes a snapshot audit", async () => {
    const actors = await createActors(prisma, `${stamp}-unused`);
    const { createCourse, addCourseContent, saveCourseAssessment, addCourseQuestion, deleteCourse, getEditableCourse } =
      await import("@/server/services/course.service");
    const { listAuditLog } = await import("@/server/services/auditQuery.service");

    const created = await createCourse(actors.admin, {
      courseCode: `DEV-U-${stamp}`,
      title: "Unused dummy",
      category: "Sales",
    });
    await addCourseContent(actors.admin, created.id, {
      type: "LINK",
      title: "Guide",
      url: "https://example.com/guide",
    });
    await saveCourseAssessment(actors.admin, created.id, { type: "QUIZ", maxAttempts: 3 });
    await addCourseQuestion(actors.admin, created.id, {
      text: "Ready?",
      options: [
        { id: "a", text: "Yes" },
        { id: "b", text: "No" },
      ],
      correctOptionId: "a",
    });

    const preview = await getEditableCourse(actors.admin, created.id);
    expect(preview.deletePreview?.deletable).toBe(true);
    expect(preview.deletePreview?.counts.contentItems).toBe(1);
    expect(preview.deletePreview?.counts.questions).toBe(1);

    await expect(deleteCourse(actors.manager, created.id, { courseCode: created.courseCode })).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
    await expect(deleteCourse(actors.employee, created.id, { courseCode: created.courseCode })).rejects.toMatchObject({
      code: "FORBIDDEN",
    });

    const deleted = await deleteCourse(actors.admin, created.id, { courseCode: created.courseCode });
    expect(deleted.deleted).toBe(true);
    expect(await prisma.course.findUnique({ where: { id: created.id } })).toBeNull();
    expect(await prisma.courseContent.count({ where: { courseId: created.id } })).toBe(0);
    expect(await prisma.assessment.count({ where: { courseId: created.id } })).toBe(0);
    expect(await prisma.question.count({ where: { assessment: { courseId: created.id } } })).toBe(0);
    expect(await prisma.kpiCourseMapping.count({ where: { courseId: created.id } })).toBe(0);
    expect(await prisma.assignment.count({ where: { courseId: created.id } })).toBe(0);

    const audit = await prisma.auditLog.findFirst({
      where: { action: "COURSE_DELETED", entityId: created.id },
    });
    expect(audit?.actorId).toBe(actors.adminUser.id);
    expect(audit?.before).toMatchObject({
      courseCode: created.courseCode,
      title: "Unused dummy",
      status: "DRAFT",
      contentItems: 1,
      questions: 1,
    });

    const listed = await listAuditLog(actors.admin, { entityType: "Course" });
    expect(listed.some((row) => row.action === "COURSE_CREATED" && row.entityId === created.id)).toBe(true);
    expect(listed.some((row) => row.action === "COURSE_DELETED" && row.entityId === created.id)).toBe(true);
    const createdRow = listed.find((row) => row.action === "COURSE_CREATED" && row.entityId === created.id);
    expect(createdRow?.after).toMatchObject({ courseCode: created.courseCode, title: "Unused dummy" });
  });

  it("deletes a course that only has untouched assignments and removes those assignments", async () => {
    const actors = await createActors(prisma, `${stamp}-touch`);
    const { deleteCourse } = await import("@/server/services/course.service");
    const course = await publishedCourse(actors.admin, `DEV-T-${stamp}`, "Untouched course");
    const assignment = await prisma.assignment.create({
      data: {
        userId: actors.employeeUser.id,
        courseId: course.id,
        source: "MANAGER",
        status: "ASSIGNED",
        assignedById: actors.adminUser.id,
      },
    });
    await prisma.notification.create({
      data: {
        userId: actors.employeeUser.id,
        type: "ASSIGNMENT_CREATED",
        title: "Training assigned",
        body: "Untouched course was assigned to you.",
        link: `/training/${assignment.id}`,
        dedupeKey: `ASSIGNMENT_CREATED:${assignment.id}`,
      },
    });

    await deleteCourse(actors.admin, course.id, { courseCode: course.courseCode });
    expect(await prisma.assignment.findUnique({ where: { id: assignment.id } })).toBeNull();
    expect(await prisma.notification.count({ where: { dedupeKey: `ASSIGNMENT_CREATED:${assignment.id}` } })).toBe(0);
    expect(await prisma.course.findUnique({ where: { id: course.id } })).toBeNull();
  });

  it("refuses delete when any assignment is started and keeps the right counts", async () => {
    const actors = await createActors(prisma, `${stamp}-started`);
    const course = await publishedCourse(actors.admin, `DEV-S-${stamp}`, "Started course");
    const content = await prisma.courseContent.findFirstOrThrow({ where: { courseId: course.id } });
    const started = await prisma.assignment.create({
      data: {
        userId: actors.employeeUser.id,
        courseId: course.id,
        source: "SELF",
        status: "IN_PROGRESS",
        startedAt: new Date(),
      },
    });
    await prisma.contentProgress.create({
      data: { assignmentId: started.id, contentId: content.id },
    });
    await prisma.assessmentAttempt.create({
      data: {
        assignmentId: started.id,
        attemptNo: 1,
        passPctAtStart: 70,
        status: "IN_PROGRESS",
        questionIds: [],
        answers: {},
      },
    });
    await prisma.assignment.create({
      data: {
        userId: actors.otherEmployee.id,
        courseId: course.id,
        source: "MANAGER",
        status: "ASSIGNED",
      },
    });

    const { deleteCourse } = await import("@/server/services/course.service");
    await expect(deleteCourse(actors.admin, course.id, { courseCode: course.courseCode })).rejects.toMatchObject({
      code: "BUSINESS_RULE",
      details: {
        code: "COURSE_IN_USE",
        counts: {
          blockingAssignments: 1,
          inProgress: 1,
          withAttempts: 1,
          untouchedAssignments: 1,
        },
      },
    });
    expect(await prisma.course.findUnique({ where: { id: course.id } })).not.toBeNull();
    expect(await prisma.assignment.count({ where: { courseId: course.id } })).toBe(2);
    expect(await prisma.contentProgress.count({ where: { assignmentId: started.id } })).toBe(1);
    expect(await prisma.assessmentAttempt.count({ where: { assignmentId: started.id } })).toBe(1);
  });

  it("does not auto-assign a deleted course again", async () => {
    const actors = await createActors(prisma, `${stamp}-auto`);
    const { confirmResult } = await import("@/server/services/result.service");
    const { runAutoAssign } = await import("@/server/services/autoAssign.service");
    const { deleteCourse } = await import("@/server/services/course.service");

    const department = await prisma.department.create({ data: { name: `Delete ${stamp}` } });
    await prisma.user.update({
      where: { id: actors.managerUser.id },
      data: { departmentId: department.id },
    });
    await prisma.user.update({
      where: { id: actors.employeeUser.id },
      data: { departmentId: department.id, managerId: actors.managerUser.id },
    });
    const manager = { ...actors.manager, departmentId: department.id };
    const kpi = await prisma.kpi.create({
      data: {
        departmentId: department.id,
        name: `Calls ${stamp}`,
        unit: "calls",
        direction: "HIGHER_IS_BETTER",
        target: 100,
        thresholdPct: 80,
        frequency: "MONTHLY",
        status: "ACTIVE",
      },
    });
    await prisma.kpiAssignment.create({
      data: {
        kpiId: kpi.id,
        userId: actors.employeeUser.id,
        personalTarget: 100,
        status: "ACTIVE",
      },
    });
    const course = await publishedCourse(actors.admin, `DEV-A-${stamp}`, "Auto course");
    await prisma.kpiCourseMapping.create({ data: { kpiId: kpi.id, courseId: course.id } });

    const cycleKey = "2026-11";
    await confirmResult(manager, {
      userId: actors.employeeUser.id,
      kpiId: kpi.id,
      cycleKey,
      value: 40,
    });
    const assigned = await prisma.assignment.findFirst({
      where: { userId: actors.employeeUser.id, courseId: course.id, source: "KPI_AUTO" },
    });
    expect(assigned?.status).toBe("ASSIGNED");
    expect(assigned?.startedAt).toBeNull();

    await deleteCourse(actors.admin, course.id, { courseCode: course.courseCode });
    expect(await prisma.assignment.count({ where: { courseId: course.id } })).toBe(0);
    expect(await prisma.kpiCourseMapping.count({ where: { courseId: course.id } })).toBe(0);

    const score = await prisma.kpiScore.findFirstOrThrow({
      where: { kpiId: kpi.id, userId: actors.employeeUser.id, cycleKey },
    });
    await prisma.$transaction(async (tx) => {
      await runAutoAssign(tx, score.id, { now: new Date("2026-12-15T00:00:00.000Z"), recheckEditedCycle: true });
    });
    expect(await prisma.assignment.count({ where: { courseId: course.id } })).toBe(0);
    expect(await prisma.course.findUnique({ where: { id: course.id } })).toBeNull();
  });
});

async function createActors(prisma: PrismaClient, stamp: string) {
  const adminUser = await prisma.user.create({
    data: { email: `admin-${stamp}@example.com`, name: "Admin", role: "ADMIN", status: "ACTIVE" },
  });
  const managerUser = await prisma.user.create({
    data: { email: `mgr-${stamp}@example.com`, name: "Manager", role: "MANAGER", status: "ACTIVE" },
  });
  const employeeUser = await prisma.user.create({
    data: {
      email: `emp-${stamp}@example.com`,
      name: "Employee",
      role: "EMPLOYEE",
      status: "ACTIVE",
      managerId: managerUser.id,
    },
  });
  const otherEmployee = await prisma.user.create({
    data: {
      email: `emp2-${stamp}@example.com`,
      name: "Other",
      role: "EMPLOYEE",
      status: "ACTIVE",
      managerId: managerUser.id,
    },
  });
  return {
    adminUser,
    managerUser,
    employeeUser,
    otherEmployee,
    admin: { id: adminUser.id, role: "ADMIN" as const, departmentId: null },
    manager: { id: managerUser.id, role: "MANAGER" as const, departmentId: null },
    employee: { id: employeeUser.id, role: "EMPLOYEE" as const, departmentId: null },
  };
}

async function publishedCourse(
  admin: { id: string; role: "ADMIN"; departmentId: null },
  courseCode: string,
  title: string,
) {
  const { createCourse, addCourseContent, saveCourseAssessment, updateCourse } = await import(
    "@/server/services/course.service"
  );
  const created = await createCourse(admin, { courseCode, title, category: "Sales" });
  await addCourseContent(admin, created.id, {
    type: "LINK",
    title: "Guide",
    url: "https://example.com/guide",
  });
  await saveCourseAssessment(admin, created.id, { type: "SUBMISSION", maxAttempts: 3 });
  await updateCourse(admin, created.id, { status: "PUBLISHED" });
  return created;
}
