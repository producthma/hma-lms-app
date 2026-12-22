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
    throw new Error("Live-use tests only use a local test database");
  }
  if (url.pathname === "/kpi_training" || url.pathname === "/") {
    url.pathname = "/kpi_training_test";
  }
  return url.toString();
}

describe("live-use scenarios", () => {
  if (!testUrl) {
    it.skip("DATABASE_URL_TEST is not set, so live-use tests are skipped", () => {});
    return;
  }

  const prisma = new PrismaClient({ datasources: { db: { url: testUrl } } });
  const stamp = `live-${Date.now()}`;

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it("keeps quiz answers, snapshots the pass mark, and returns ASSIGNMENT_NOT_ACTIVE after removal", async () => {
    const department = await prisma.department.create({ data: { name: `Live ${stamp}` } });
    const manager = await prisma.user.create({
      data: { email: `mgr-${stamp}@example.com`, name: "Manager", role: "MANAGER", status: "ACTIVE", departmentId: department.id },
    });
    const employee = await prisma.user.create({
      data: { email: `emp-${stamp}@example.com`, name: "Employee", role: "EMPLOYEE", status: "ACTIVE", departmentId: department.id, managerId: manager.id },
    });
    const course = await prisma.course.create({
      data: { courseCode: `L-${stamp}`, title: "Live course", category: "Sales", status: "PUBLISHED" },
    });
    const assessment = await prisma.assessment.create({
      data: { courseId: course.id, type: "QUIZ", maxAttempts: 3 },
    });
    const question = await prisma.question.create({
      data: {
        assessmentId: assessment.id,
        questionNo: 1,
        text: "Ready?",
        options: [{ id: "A", text: "Yes" }, { id: "B", text: "No" }],
        correctOptionId: "A",
      },
    });
    const content = await prisma.courseContent.create({
      data: { courseId: course.id, position: 1, type: "LINK", title: "Guide", url: "https://example.com/guide", active: true },
    });
    const assignment = await prisma.assignment.create({
      data: { userId: employee.id, courseId: course.id, source: "MANAGER", status: "IN_PROGRESS", assignedById: manager.id },
    });
    await prisma.contentProgress.create({ data: { assignmentId: assignment.id, contentId: content.id } });
    const actor = { id: employee.id, role: "EMPLOYEE" as const, departmentId: department.id };
    const { getPassPct } = await import("@/server/lib/settings");
    const passAtStart = await getPassPct();
    const { saveAnswers, startAttempt, submitAttempt } = await import("@/server/services/attempt.service");
    const started = await startAttempt(actor, assignment.id);
    await saveAnswers(actor, started.id, { [question.id]: "A" });
    const again = await prisma.assessmentAttempt.findUniqueOrThrow({ where: { id: started.id } });
    expect(again.answers).toMatchObject({ [question.id]: "A" });
    expect(again.passPctAtStart).toBe(passAtStart);
    expect(again.questionIds).toEqual([question.id]);

    await prisma.setting.upsert({ where: { key: "passPct" }, update: { value: 100 }, create: { key: "passPct", value: 100 } });
    await prisma.question.update({ where: { id: question.id }, data: { text: "Changed?" } });
    const submitted = await submitAttempt(actor, started.id, { answers: { [question.id]: "A" } });
    expect(submitted.passed).toBe(true);
    await prisma.setting.upsert({ where: { key: "passPct" }, update: { value: passAtStart }, create: { key: "passPct", value: passAtStart } });

    const second = await prisma.assignment.create({
      data: { userId: employee.id, courseId: (await prisma.course.create({ data: { courseCode: `L2-${stamp}`, title: "Second", category: "Sales", status: "PUBLISHED" } })).id, source: "MANAGER", status: "IN_PROGRESS" },
    });
    const { removeAssignment } = await import("@/server/services/assignment.service");
    await removeAssignment({ id: manager.id, role: "MANAGER", departmentId: department.id }, second.id, "Removed mid-course");
    const { markViewed } = await import("@/server/services/enrollment.service");
    await expect(markViewed(actor, second.id, "missing")).rejects.toMatchObject({ details: { code: "ASSIGNMENT_NOT_ACTIVE" } });
  });

  it("recalculates progress after a content item is inactivated and rejects an inactive session user", async () => {
    const user = await prisma.user.create({
      data: { email: `off-${stamp}@example.com`, name: "Off", role: "EMPLOYEE", status: "INACTIVE" },
    });
    const { loadActiveSessionUser } = await import("@/server/services/auth.service");
    await expect(loadActiveSessionUser(user.id)).rejects.toThrow();

    const course = await prisma.course.create({
      data: { courseCode: `P-${stamp}`, title: "Progress", category: "Sales", status: "PUBLISHED" },
    });
    const first = await prisma.courseContent.create({
      data: { courseId: course.id, position: 1, type: "LINK", title: "One", url: "https://example.com/1", active: true },
    });
    const second = await prisma.courseContent.create({
      data: { courseId: course.id, position: 2, type: "LINK", title: "Two", url: "https://example.com/2", active: false },
    });
    const owner = await prisma.user.create({
      data: { email: `own-${stamp}@example.com`, name: "Owner", role: "EMPLOYEE", status: "ACTIVE" },
    });
    const assignment = await prisma.assignment.create({
      data: { userId: owner.id, courseId: course.id, source: "SELF", status: "IN_PROGRESS" },
    });
    await prisma.contentProgress.create({ data: { assignmentId: assignment.id, contentId: first.id } });
    await prisma.contentProgress.create({ data: { assignmentId: assignment.id, contentId: second.id } });
    const { getPlayer } = await import("@/server/services/enrollment.service");
    const player = await getPlayer({ id: owner.id, role: "EMPLOYEE", departmentId: null }, assignment.id);
    expect(player.progress).toEqual({ viewed: 1, total: 1, progressPct: 100 });
  });

  it("shows What's new once and stores lastSeenVersion", async () => {
    const user = await prisma.user.create({
      data: { email: `seen-${stamp}@example.com`, name: "Seen", role: "EMPLOYEE", status: "ACTIVE" },
    });
    const actor = { id: user.id, role: "EMPLOYEE" as const, departmentId: null };
    const { markVersionSeen, whatsNew } = await import("@/server/services/release.service");
    const first = await whatsNew(actor);
    expect(first.notes.length).toBeGreaterThan(0);
    await markVersionSeen(actor);
    const second = await whatsNew(actor);
    expect(second.notes).toEqual([]);
  });
});
