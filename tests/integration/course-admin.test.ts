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
    throw new Error("Course admin tests only use a local test database");
  }
  if (url.pathname === "/kpi_training" || url.pathname === "/") {
    url.pathname = "/kpi_training_test";
  }
  return url.toString();
}

describe("in-app course writes", () => {
  if (!testUrl) {
    it.skip("DATABASE_URL_TEST is not set, so course writes are skipped", () => {});
    return;
  }

  const prisma = new PrismaClient({ datasources: { db: { url: testUrl } } });
  const stamp = `course-${Date.now()}`;

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it("lets an admin draft, publish, and archive a course while keeping ids, progress, and attempt questions", async () => {
    const {
      addCourseContent,
      addCourseQuestion,
      createCourse,
      saveCourseAssessment,
      updateCourse,
      updateCourseContent,
      updateCourseQuestion,
    } = await import("@/server/services/course.service");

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
    const admin = { id: adminUser.id, role: "ADMIN" as const, departmentId: null };
    const manager = { id: managerUser.id, role: "MANAGER" as const, departmentId: null };
    const employee = { id: employeeUser.id, role: "EMPLOYEE" as const, departmentId: null };

    await expect(
      createCourse(employee, {
        courseCode: `NO2-${stamp}`,
        title: "Denied",
        category: "Sales",
      }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(
      createCourse(manager, {
        courseCode: `MGR-${stamp}`,
        title: "Manager draft",
        category: "Sales",
      }),
    ).resolves.toMatchObject({ title: "Manager draft" });

    const created = await createCourse(admin, {
      courseCode: `CS-${stamp}`,
      title: "Draft course",
      description: "First draft",
      category: "Sales",
      skillTags: ["calls"],
      durationMinutes: 20,
    });
    expect(created.status).toBe("DRAFT");

    await expect(updateCourse(admin, created.id, { status: "PUBLISHED" })).rejects.toMatchObject({
      code: "BUSINESS_RULE",
    });

    const first = await addCourseContent(admin, created.id, {
      type: "LINK",
      title: "Guide",
      url: "https://example.com/guide",
    });
    const second = await addCourseContent(admin, created.id, {
      type: "VIDEO",
      title: "Walkthrough",
      url: "https://example.com/video",
    });
    await saveCourseAssessment(admin, created.id, { type: "QUIZ", maxAttempts: 3 });
    const question = await addCourseQuestion(admin, created.id, {
      text: "Ready?",
      options: [
        { id: "a", text: "Yes" },
        { id: "b", text: "No" },
      ],
      correctOptionId: "a",
    });

    const published = await updateCourse(admin, created.id, {
      title: "Published course",
      status: "PUBLISHED",
    });
    expect(published.status).toBe("PUBLISHED");

    const assignment = await prisma.assignment.create({
      data: {
        userId: employeeUser.id,
        courseId: created.id,
        source: "SELF",
        status: "IN_PROGRESS",
      },
    });
    await prisma.contentProgress.create({
      data: { assignmentId: assignment.id, contentId: first.id },
    });
    const attempt = await prisma.assessmentAttempt.create({
      data: {
        assignmentId: assignment.id,
        attemptNo: 1,
        passPctAtStart: 70,
        status: "IN_PROGRESS",
        questionIds: [question.id],
        answers: {},
      },
    });

    await updateCourseContent(admin, created.id, first.id, { position: 2 });
    const moved = await prisma.courseContent.findUniqueOrThrow({ where: { id: first.id } });
    expect(moved.id).toBe(first.id);
    expect(moved.position).toBe(2);
    expect(await prisma.contentProgress.count({ where: { contentId: first.id } })).toBe(1);
    const neighbour = await prisma.courseContent.findUniqueOrThrow({ where: { id: second.id } });
    expect(neighbour.position).toBe(1);

    const edited = await updateCourseQuestion(admin, created.id, question.id, { text: "Still ready?" });
    expect(edited.id).not.toBe(question.id);
    const original = await prisma.question.findUniqueOrThrow({ where: { id: question.id } });
    expect(original.text).toBe("Ready?");
    expect(original.active).toBe(false);
    const kept = await prisma.assessmentAttempt.findUniqueOrThrow({ where: { id: attempt.id } });
    expect(kept.questionIds).toEqual([question.id]);

    const archived = await updateCourse(admin, created.id, { status: "ARCHIVED" });
    expect(archived.id).toBe(created.id);
    expect(archived.status).toBe("ARCHIVED");
    expect(await prisma.assignment.count({ where: { id: assignment.id } })).toBe(1);
    expect(await prisma.course.findUniqueOrThrow({ where: { id: created.id } })).toMatchObject({
      id: created.id,
      courseCode: `CS-${stamp}`,
    });

    const audits = await prisma.auditLog.findMany({
      where: { actorId: adminUser.id, entityId: { in: [created.id, first.id, question.id, edited.id] } },
      select: { action: true, actorId: true },
    });
    expect(audits.some((row) => row.action === "COURSE_CREATED" && row.actorId === adminUser.id)).toBe(true);
    expect(audits.some((row) => row.action === "COURSE_PUBLISHED" && row.actorId === adminUser.id)).toBe(true);
    expect(audits.some((row) => row.action === "COURSE_ARCHIVED" && row.actorId === adminUser.id)).toBe(true);
  });
});
