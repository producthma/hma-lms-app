import { Prisma } from "@prisma/client";

import type {
  CourseAssessmentInput,
  CourseContentInput,
  CourseQuestionInput,
  CreateCourseInput,
  DeleteCourseInput,
  UpdateCourseContentInput,
  UpdateCourseInput,
  UpdateCourseQuestionInput,
} from "@/schemas/courses";
import type { Actor } from "@/server/auth/actor";
import { prisma } from "@/server/lib/db";
import { AppError } from "@/server/lib/errors";
import {
  autoAssignNoticeKeys,
  notificationPointsAtAssignment,
  summarizeCourseDelete,
  type CourseDeleteAssignment,
} from "@/server/lib/courseDeleteRules";
import {
  assertCanEditCourses,
  assertContentTitle,
  assertContentUrl,
  assertCourseCategory,
  assertCourseCode,
  assertCourseEditable,
  assertCourseTitle,
  assertDuration,
  assertQuestionOptions,
  assertQuestionText,
  normalizeTags,
  publishBlockers,
  questionUsedByAttempt,
  type QuestionOption,
} from "@/server/lib/courseWriteRules";
import { assertCanDeleteCourses } from "@/server/policies/access";
import { writeAudit } from "@/server/services/audit.service";

export async function getEditableCourse(actor: Actor, id: string) {
  assertCanEditCourses(actor);
  const course = await prisma.course.findUnique({
    where: { id },
    include: {
      contents: { orderBy: { position: "asc" } },
      assessment: { include: { questions: { orderBy: { questionNo: "asc" } } } },
      kpiMappings: { include: { kpi: { select: { id: true, name: true } } } },
      assignments: {
        select: {
          id: true,
          userId: true,
          status: true,
          startedAt: true,
          completedAt: true,
          attemptsUsed: true,
          deadline: true,
          progress: { select: { id: true } },
          attempts: {
            select: {
              id: true,
              submissionText: true,
              submissionFileKey: true,
              reviewedAt: true,
              reviewedById: true,
            },
          },
          impact: { select: { id: true } },
        },
      },
    },
  });
  if (!course) {
    throw new AppError("NOT_FOUND", "Course not found");
  }
  const deletePreview =
    actor.role === "ADMIN"
      ? summarizeCourseDelete({
          contentItems: course.contents.length,
          questions: course.assessment?.questions.length ?? 0,
          kpiLinks: course.kpiMappings.length,
          assignments: course.assignments.map(toDeleteAssignment),
          now: new Date(),
        })
      : null;
  return {
    id: course.id,
    courseCode: course.courseCode,
    title: course.title,
    description: course.description,
    category: course.category,
    skillTags: course.skillTags,
    durationMinutes: course.durationMinutes,
    status: course.status,
    contents: course.contents.map((item) => ({
      id: item.id,
      position: item.position,
      title: item.title,
      type: item.type,
      url: item.url,
      active: item.active,
    })),
    assessment: course.assessment
      ? {
          id: course.assessment.id,
          type: course.assessment.type,
          instructions: course.assessment.instructions,
          maxAttempts: course.assessment.maxAttempts,
          timeLimitMinutes: course.assessment.timeLimitMinutes,
          questions: course.assessment.questions.map((question) => ({
            id: question.id,
            questionNo: question.questionNo,
            text: question.text,
            active: question.active,
            options: asOptions(question.options),
            correctOptionId: question.correctOptionId,
            points: question.points,
          })),
        }
      : null,
    kpis: course.kpiMappings.map((link) => link.kpi),
    deletePreview,
    publishBlockers: publishBlockers({
      activeContentCount: course.contents.filter((item) => item.active).length,
      assessmentType: course.assessment?.type ?? null,
      questions: (course.assessment?.questions ?? []).map((question) => ({
        active: question.active,
        options: asOptions(question.options),
        correctOptionId: question.correctOptionId,
      })),
    }),
  };
}

export async function deleteCourse(actor: Actor, id: string, input: DeleteCourseInput) {
  assertCanDeleteCourses(actor);
  const confirmedCode = input.courseCode.trim();
  return prisma.$transaction(async (tx) => {
    const course = await tx.course.findUnique({
      where: { id },
      include: {
        contents: { select: { id: true } },
        assessment: { include: { questions: { select: { id: true } } } },
        kpiMappings: { select: { id: true } },
        assignments: {
          select: {
            id: true,
            userId: true,
            status: true,
            startedAt: true,
            completedAt: true,
            attemptsUsed: true,
            deadline: true,
            source: true,
            triggeringScoreId: true,
            progress: { select: { id: true } },
            attempts: {
              select: {
                id: true,
                submissionText: true,
                submissionFileKey: true,
                reviewedAt: true,
                reviewedById: true,
              },
            },
            impact: { select: { id: true } },
          },
        },
      },
    });
    if (!course) {
      throw new AppError("NOT_FOUND", "Course not found");
    }
    if (confirmedCode !== course.courseCode) {
      throw new AppError("BUSINESS_RULE", "Type the course code to confirm deletion");
    }

    const preview = summarizeCourseDelete({
      contentItems: course.contents.length,
      questions: course.assessment?.questions.length ?? 0,
      kpiLinks: course.kpiMappings.length,
      assignments: course.assignments.map(toDeleteAssignment),
      now: new Date(),
    });
    if (!preview.deletable) {
      throw new AppError("BUSINESS_RULE", preview.reason ?? "Archive the course instead.", {
        code: "COURSE_IN_USE",
        counts: preview.counts,
      });
    }

    const assignmentIds = course.assignments.map((assignment) => assignment.id);
    const notices = assignmentIds.length
      ? await tx.notification.findMany({
          where: {
            OR: assignmentIds.flatMap((assignmentId) => [
              { link: `/training/${assignmentId}` },
              { dedupeKey: { contains: assignmentId } },
            ]),
          },
          select: { id: true, link: true, dedupeKey: true },
        })
      : [];
    const noticeIds = notices
      .filter((notice) => assignmentIds.some((assignmentId) => notificationPointsAtAssignment(notice, assignmentId)))
      .map((notice) => notice.id);

    const autoScoreIds = [
      ...new Set(
        course.assignments
          .filter((assignment) => assignment.source === "KPI_AUTO" && assignment.triggeringScoreId)
          .map((assignment) => assignment.triggeringScoreId)
          .filter((scoreId): scoreId is string => Boolean(scoreId)),
      ),
    ];
    if (autoScoreIds.length > 0) {
      const remaining = await tx.assignment.findMany({
        where: { triggeringScoreId: { in: autoScoreIds }, id: { notIn: assignmentIds } },
        select: { triggeringScoreId: true },
      });
      const remainingScores = new Set(remaining.map((row) => row.triggeringScoreId));
      const autoKeys = autoScoreIds.filter((scoreId) => !remainingScores.has(scoreId)).flatMap(autoAssignNoticeKeys);
      if (autoKeys.length > 0) {
        const autoNotices = await tx.notification.findMany({
          where: { dedupeKey: { in: autoKeys } },
          select: { id: true },
        });
        noticeIds.push(...autoNotices.map((notice) => notice.id));
      }
    }

    if (noticeIds.length > 0) {
      await tx.notification.deleteMany({ where: { id: { in: [...new Set(noticeIds)] } } });
    }
    if (assignmentIds.length > 0) {
      await tx.assignment.deleteMany({ where: { id: { in: assignmentIds } } });
    }
    await tx.kpiCourseMapping.deleteMany({ where: { courseId: course.id } });
    if (course.assessment) {
      await tx.question.deleteMany({ where: { assessmentId: course.assessment.id } });
      await tx.assessment.delete({ where: { id: course.assessment.id } });
    }
    await tx.courseContent.deleteMany({ where: { courseId: course.id } });
    await tx.course.delete({ where: { id: course.id } });

    const snapshot = {
      courseCode: course.courseCode,
      title: course.title,
      status: course.status,
      contentItems: preview.counts.contentItems,
      questions: preview.counts.questions,
      kpiLinks: preview.counts.kpiLinks,
      assignments: preview.counts.untouchedAssignments,
      people: preview.counts.people,
      notifications: noticeIds.length,
    };
    await writeAudit(tx, {
      actorId: actor.id,
      action: "COURSE_DELETED",
      entityType: "Course",
      entityId: course.id,
      before: snapshot,
      after: { deleted: true, ...snapshot },
    });
    return { id: course.id, courseCode: course.courseCode, deleted: true, snapshot };
  });
}

export async function createCourse(actor: Actor, input: CreateCourseInput) {
  assertCanEditCourses(actor);
  const courseCode = assertCourseCode(input.courseCode);
  const title = assertCourseTitle(input.title);
  const category = assertCourseCategory(input.category);
  const durationMinutes = assertDuration(input.durationMinutes);
  const skillTags = normalizeTags(input.skillTags);

  return prisma.$transaction(async (tx) => {
    const existing = await tx.course.findFirst({
      where: { courseCode: { equals: courseCode, mode: "insensitive" } },
      select: { id: true },
    });
    if (existing) {
      throw new AppError("CONFLICT", "A course with this code already exists");
    }
    const saved = await tx.course.create({
      data: {
        courseCode,
        title,
        description: blankToNull(input.description),
        category,
        skillTags,
        durationMinutes,
        status: "DRAFT",
      },
    });
    await writeAudit(tx, {
      actorId: actor.id,
      action: "COURSE_CREATED",
      entityType: "Course",
      entityId: saved.id,
      after: { courseCode, title, status: "DRAFT" },
    });
    return { id: saved.id, courseCode: saved.courseCode, title: saved.title, status: saved.status };
  });
}

export async function updateCourse(actor: Actor, id: string, input: UpdateCourseInput) {
  assertCanEditCourses(actor);
  return prisma.$transaction(async (tx) => {
    const course = await tx.course.findUnique({
      where: { id },
      include: {
        contents: true,
        assessment: { include: { questions: true } },
      },
    });
    if (!course) {
      throw new AppError("NOT_FOUND", "Course not found");
    }

    const nextStatus = input.status ?? course.status;
    if (course.status === "ARCHIVED" && nextStatus === "ARCHIVED" && hasFieldEdits(input)) {
      throw new AppError("BUSINESS_RULE", "Restore this course before editing it");
    }
    if (course.status !== "ARCHIVED" && nextStatus !== "ARCHIVED") {
      assertCourseEditable(course.status);
    }

    const title = input.title == null ? course.title : assertCourseTitle(input.title);
    const category = input.category == null ? course.category : assertCourseCategory(input.category);
    const durationMinutes =
      input.durationMinutes === undefined ? course.durationMinutes : assertDuration(input.durationMinutes);
    const skillTags = input.skillTags === undefined ? course.skillTags : normalizeTags(input.skillTags);
    const description = input.description === undefined ? course.description : blankToNull(input.description);

    if (nextStatus === "PUBLISHED") {
      const blockers = publishBlockers({
        activeContentCount: course.contents.filter((item) => item.active).length,
        assessmentType: course.assessment?.type ?? null,
        questions: (course.assessment?.questions ?? []).map((question) => ({
          active: question.active,
          options: asOptions(question.options),
          correctOptionId: question.correctOptionId,
        })),
      });
      if (blockers.length > 0) {
        throw new AppError("BUSINESS_RULE", `Cannot publish: ${blockers.join(", ")}`);
      }
    }

    const saved = await tx.course.update({
      where: { id },
      data: { title, description, category, skillTags, durationMinutes, status: nextStatus },
    });

    const action =
      course.status !== "ARCHIVED" && nextStatus === "ARCHIVED"
        ? "COURSE_ARCHIVED"
        : course.status === "ARCHIVED" && nextStatus !== "ARCHIVED"
          ? "COURSE_RESTORED"
          : course.status !== "PUBLISHED" && nextStatus === "PUBLISHED"
            ? "COURSE_PUBLISHED"
            : "COURSE_UPDATED";

    await writeAudit(tx, {
      actorId: actor.id,
      action,
      entityType: "Course",
      entityId: saved.id,
      before: {
        title: course.title,
        category: course.category,
        status: course.status,
        durationMinutes: course.durationMinutes,
      },
      after: {
        title: saved.title,
        category: saved.category,
        status: saved.status,
        durationMinutes: saved.durationMinutes,
      },
    });
    return { id: saved.id, status: saved.status, title: saved.title };
  });
}

export async function addCourseContent(actor: Actor, courseId: string, input: CourseContentInput) {
  assertCanEditCourses(actor);
  const title = assertContentTitle(input.title);
  const url = assertContentUrl(input.url);
  return prisma.$transaction(async (tx) => {
    const course = await requireEditableCourse(tx, courseId);
    const last = await tx.courseContent.findFirst({
      where: { courseId },
      orderBy: { position: "desc" },
      select: { position: true },
    });
    const saved = await tx.courseContent.create({
      data: {
        courseId,
        type: input.type,
        title,
        url,
        position: (last?.position ?? 0) + 1,
        active: true,
      },
    });
    await writeAudit(tx, {
      actorId: actor.id,
      action: "COURSE_CONTENT_ADDED",
      entityType: "CourseContent",
      entityId: saved.id,
      after: { courseId, title, url, position: saved.position },
    });
    await unpublishIfInvalid(tx, course.id, actor.id);
    return { id: saved.id, position: saved.position };
  });
}

export async function updateCourseContent(
  actor: Actor,
  courseId: string,
  contentId: string,
  input: UpdateCourseContentInput,
) {
  assertCanEditCourses(actor);
  return prisma.$transaction(async (tx) => {
    await requireEditableCourse(tx, courseId);
    const content = await tx.courseContent.findFirst({ where: { id: contentId, courseId } });
    if (!content) {
      throw new AppError("NOT_FOUND", "Content not found");
    }
    const title = input.title == null ? content.title : assertContentTitle(input.title);
    const url = input.url == null ? content.url : assertContentUrl(input.url);
    const type = input.type ?? content.type;
    const active = input.active ?? content.active;

    if (input.position != null && input.position !== content.position) {
      await moveContent(tx, courseId, content.id, input.position);
    }

    const saved = await tx.courseContent.update({
      where: { id: content.id },
      data: { title, url, type, active },
    });
    await writeAudit(tx, {
      actorId: actor.id,
      action: active ? "COURSE_CONTENT_UPDATED" : "COURSE_CONTENT_ARCHIVED",
      entityType: "CourseContent",
      entityId: saved.id,
      before: { title: content.title, url: content.url, position: content.position, active: content.active },
      after: { title: saved.title, url: saved.url, position: saved.position, active: saved.active },
    });
    await unpublishIfInvalid(tx, courseId, actor.id);
    return { id: saved.id, position: saved.position, active: saved.active };
  });
}

export async function saveCourseAssessment(actor: Actor, courseId: string, input: CourseAssessmentInput) {
  assertCanEditCourses(actor);
  return prisma.$transaction(async (tx) => {
    await requireEditableCourse(tx, courseId);
    const existing = await tx.assessment.findUnique({ where: { courseId } });
    const saved = await tx.assessment.upsert({
      where: { courseId },
      update: {
        type: input.type,
        instructions: input.instructions === undefined ? existing?.instructions ?? null : blankToNull(input.instructions),
        maxAttempts: input.maxAttempts ?? existing?.maxAttempts ?? 3,
        timeLimitMinutes:
          input.timeLimitMinutes === undefined ? existing?.timeLimitMinutes ?? null : input.timeLimitMinutes,
      },
      create: {
        courseId,
        type: input.type,
        instructions: blankToNull(input.instructions),
        maxAttempts: input.maxAttempts ?? 3,
        timeLimitMinutes: input.timeLimitMinutes ?? null,
      },
    });
    await writeAudit(tx, {
      actorId: actor.id,
      action: "COURSE_ASSESSMENT_UPDATED",
      entityType: "Assessment",
      entityId: saved.id,
      before: existing
        ? { type: existing.type, maxAttempts: existing.maxAttempts, timeLimitMinutes: existing.timeLimitMinutes }
        : null,
      after: { type: saved.type, maxAttempts: saved.maxAttempts, timeLimitMinutes: saved.timeLimitMinutes },
    });
    await unpublishIfInvalid(tx, courseId, actor.id);
    return { id: saved.id, type: saved.type };
  });
}

export async function addCourseQuestion(actor: Actor, courseId: string, input: CourseQuestionInput) {
  assertCanEditCourses(actor);
  const text = assertQuestionText(input.text);
  const checked = assertQuestionOptions(input.options, input.correctOptionId);
  return prisma.$transaction(async (tx) => {
    await requireEditableCourse(tx, courseId);
    const assessment = await tx.assessment.findUnique({ where: { courseId } });
    if (!assessment || assessment.type !== "QUIZ") {
      throw new AppError("BUSINESS_RULE", "Add a quiz assessment before adding questions");
    }
    const last = await tx.question.findFirst({
      where: { assessmentId: assessment.id },
      orderBy: { questionNo: "desc" },
      select: { questionNo: true },
    });
    const questionNo = (last?.questionNo ?? 0) + 1;
    const saved = await tx.question.create({
      data: {
        assessmentId: assessment.id,
        questionNo,
        text,
        options: checked.options as Prisma.InputJsonValue,
        correctOptionId: checked.correctOptionId,
        points: input.points ?? 1,
        position: questionNo,
        active: true,
      },
    });
    await writeAudit(tx, {
      actorId: actor.id,
      action: "COURSE_QUESTION_ADDED",
      entityType: "Question",
      entityId: saved.id,
      after: { courseId, questionNo, text },
    });
    await unpublishIfInvalid(tx, courseId, actor.id);
    return { id: saved.id, questionNo: saved.questionNo };
  });
}

export async function updateCourseQuestion(
  actor: Actor,
  courseId: string,
  questionId: string,
  input: UpdateCourseQuestionInput,
) {
  assertCanEditCourses(actor);
  return prisma.$transaction(async (tx) => {
    await requireEditableCourse(tx, courseId);
    const assessment = await tx.assessment.findUnique({ where: { courseId } });
    if (!assessment) {
      throw new AppError("NOT_FOUND", "Question not found");
    }
    const question = await tx.question.findFirst({
      where: { id: questionId, assessmentId: assessment.id },
    });
    if (!question) {
      throw new AppError("NOT_FOUND", "Question not found");
    }

    const text = input.text == null ? question.text : assertQuestionText(input.text);
    const options = input.options ?? asOptions(question.options);
    const correctOptionId = input.correctOptionId ?? question.correctOptionId;
    const checked = assertQuestionOptions(options, correctOptionId);
    const points = input.points ?? question.points;
    const active = input.active ?? question.active;
    const contentChanged =
      text !== question.text ||
      points !== question.points ||
      checked.correctOptionId !== question.correctOptionId ||
      JSON.stringify(checked.options) !== JSON.stringify(asOptions(question.options));

    const attempts = contentChanged
      ? await tx.assessmentAttempt.findMany({
          where: { assignment: { courseId } },
          select: { questionIds: true },
        })
      : [];
    const used = attempts.some((attempt) => questionUsedByAttempt(question.id, attempt.questionIds));

    if (contentChanged && used) {
      await tx.question.update({
        where: { id: question.id },
        data: { active: false },
      });
      const last = await tx.question.findFirst({
        where: { assessmentId: assessment.id },
        orderBy: { questionNo: "desc" },
        select: { questionNo: true },
      });
      const questionNo = (last?.questionNo ?? 0) + 1;
      const replacement = await tx.question.create({
        data: {
          assessmentId: assessment.id,
          questionNo,
          text,
          options: checked.options as Prisma.InputJsonValue,
          correctOptionId: checked.correctOptionId,
          points,
          position: questionNo,
          active,
        },
      });
      await writeAudit(tx, {
        actorId: actor.id,
        action: "COURSE_QUESTION_UPDATED",
        entityType: "Question",
        entityId: replacement.id,
        before: { id: question.id, text: question.text, correctOptionId: question.correctOptionId },
        after: { id: replacement.id, text, correctOptionId: checked.correctOptionId, replacedQuestionId: question.id },
      });
      await unpublishIfInvalid(tx, courseId, actor.id);
      return { id: replacement.id, replacedQuestionId: question.id };
    }

    const saved = await tx.question.update({
      where: { id: question.id },
      data: {
        text,
        options: checked.options as Prisma.InputJsonValue,
        correctOptionId: checked.correctOptionId,
        points,
        active,
      },
    });
    await writeAudit(tx, {
      actorId: actor.id,
      action: active ? "COURSE_QUESTION_UPDATED" : "COURSE_QUESTION_ARCHIVED",
      entityType: "Question",
      entityId: saved.id,
      before: { text: question.text, active: question.active },
      after: { text: saved.text, active: saved.active },
    });
    await unpublishIfInvalid(tx, courseId, actor.id);
    return { id: saved.id };
  });
}

async function requireEditableCourse(tx: Prisma.TransactionClient, courseId: string) {
  const course = await tx.course.findUnique({ where: { id: courseId }, select: { id: true, status: true } });
  if (!course) {
    throw new AppError("NOT_FOUND", "Course not found");
  }
  assertCourseEditable(course.status);
  return course;
}

async function moveContent(
  tx: Prisma.TransactionClient,
  courseId: string,
  contentId: string,
  targetPosition: number,
) {
  const items = await tx.courseContent.findMany({
    where: { courseId },
    orderBy: { position: "asc" },
  });
  const current = items.find((item) => item.id === contentId);
  if (!current) {
    throw new AppError("NOT_FOUND", "Content not found");
  }
  const ordered = items.filter((item) => item.id !== contentId);
  const index = Math.min(Math.max(targetPosition, 1), ordered.length + 1) - 1;
  ordered.splice(index, 0, current);
  for (const [offset, item] of ordered.entries()) {
    await tx.courseContent.update({
      where: { id: item.id },
      data: { position: -(offset + 1) },
    });
  }
  for (const [offset, item] of ordered.entries()) {
    await tx.courseContent.update({
      where: { id: item.id },
      data: { position: offset + 1 },
    });
  }
}

async function unpublishIfInvalid(tx: Prisma.TransactionClient, courseId: string, actorId: string) {
  const course = await tx.course.findUnique({
    where: { id: courseId },
    include: { contents: true, assessment: { include: { questions: true } } },
  });
  if (!course || course.status !== "PUBLISHED") {
    return;
  }
  const blockers = publishBlockers({
    activeContentCount: course.contents.filter((item) => item.active).length,
    assessmentType: course.assessment?.type ?? null,
    questions: (course.assessment?.questions ?? []).map((question) => ({
      active: question.active,
      options: asOptions(question.options),
      correctOptionId: question.correctOptionId,
    })),
  });
  if (blockers.length === 0) {
    return;
  }
  await tx.course.update({ where: { id: courseId }, data: { status: "DRAFT" } });
  await writeAudit(tx, {
    actorId,
    action: "COURSE_UPDATED",
    entityType: "Course",
    entityId: courseId,
    before: { status: "PUBLISHED" },
    after: { status: "DRAFT", reason: blockers.join(", ") },
  });
}

function hasFieldEdits(input: UpdateCourseInput): boolean {
  return (
    input.title !== undefined ||
    input.description !== undefined ||
    input.category !== undefined ||
    input.skillTags !== undefined ||
    input.durationMinutes !== undefined
  );
}

function blankToNull(value: string | null | undefined): string | null {
  const trimmed = value?.trim() ?? "";
  return trimmed ? trimmed : null;
}

function toDeleteAssignment(assignment: {
  id: string;
  userId: string;
  status: CourseDeleteAssignment["status"];
  startedAt: Date | null;
  completedAt: Date | null;
  attemptsUsed: number;
  deadline: Date | null;
  progress: { id: string }[];
  attempts: {
    id: string;
    submissionText: string | null;
    submissionFileKey: string | null;
    reviewedAt: Date | null;
    reviewedById: string | null;
  }[];
  impact: { id: string } | null;
}): CourseDeleteAssignment {
  return {
    id: assignment.id,
    userId: assignment.userId,
    status: assignment.status,
    startedAt: assignment.startedAt,
    completedAt: assignment.completedAt,
    attemptsUsed: assignment.attemptsUsed,
    deadline: assignment.deadline,
    progressCount: assignment.progress.length,
    attemptCount: assignment.attempts.length,
    submissionCount: assignment.attempts.filter((attempt) => attempt.submissionText || attempt.submissionFileKey).length,
    reviewCount: assignment.attempts.filter((attempt) => attempt.reviewedAt || attempt.reviewedById).length,
    hasImpact: assignment.impact != null,
  };
}

function asOptions(value: unknown): QuestionOption[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value.flatMap((option) => {
    if (option && typeof option === "object" && "id" in option && "text" in option) {
      return [{ id: String(option.id), text: String(option.text) }];
    }
    return [];
  });
}
