import type { Actor } from "@/server/auth/actor";
import { contentProgress, selfEnrollDecision } from "@/server/lib/courseRules";
import { attemptsLeft, isOverdue } from "@/server/lib/trainingRules";
import { AppError } from "@/server/lib/errors";
import { prisma } from "@/server/lib/db";

const activeStatuses = ["ASSIGNED", "IN_PROGRESS", "PENDING_REVIEW"] as const;

export async function selfEnroll(actor: Actor, courseId: string) {
  const course = await prisma.course.findUnique({ where: { id: courseId } });
  if (!course) {
    throw new AppError("NOT_FOUND", "Course not found");
  }
  const active = await prisma.assignment.findFirst({
    where: { userId: actor.id, courseId, status: { in: [...activeStatuses] } },
  });
  const decision = selfEnrollDecision({
    courseStatus: course.status,
    hasActiveAssignment: Boolean(active),
  });
  if (decision === "rejected") {
    throw new AppError("BUSINESS_RULE", "Only a published course can be enrolled.");
  }
  if (decision === "open" && active) {
    return { id: active.id, courseId: active.courseId, status: active.status, source: active.source };
  }
  const created = await prisma.assignment.create({
    data: {
      userId: actor.id,
      courseId,
      source: "SELF",
      deadline: null,
      mandatory: false,
      status: "ASSIGNED",
    },
  });
  return { id: created.id, courseId: created.courseId, status: created.status, source: created.source };
}

export async function getPlayer(actor: Actor, assignmentId: string) {
  const assignment = await prisma.assignment.findUnique({
    where: { id: assignmentId },
    include: {
      course: {
        include: {
          contents: { where: { active: true }, orderBy: { position: "asc" } },
          assessment: { select: { type: true, maxAttempts: true, timeLimitMinutes: true } },
        },
      },
      progress: true,
      attempts: { where: { status: "IN_PROGRESS" }, select: { id: true }, take: 1 },
      triggeringKpi: { select: { id: true, name: true } },
    },
  });
  if (!assignment || assignment.userId !== actor.id) {
    throw new AppError("NOT_FOUND", "Training not found");
  }
  if (assignment.status === "REMOVED" || assignment.status === "CANCELLED") {
    throw new AppError("BUSINESS_RULE", "Your manager removed this training", { code: "ASSIGNMENT_NOT_ACTIVE" });
  }
  const viewedIds = assignment.progress.map((item) => item.contentId);
  const activeIds = assignment.course.contents.map((item) => item.id);
  const progress = contentProgress(viewedIds, activeIds);
  return {
    id: assignment.id,
    status: assignment.status,
    course: {
      id: assignment.course.id,
      title: assignment.course.title,
      status: assignment.course.status,
    },
    progress,
    contents: assignment.course.contents.map((item) => ({
      id: item.id,
      title: item.title,
      type: item.type,
      url: item.url,
      viewed: viewedIds.includes(item.id),
    })),
    source: assignment.source,
    kpi: assignment.triggeringKpi,
    deadline: assignment.deadline,
    isOverdue: isOverdue({ deadline: assignment.deadline, status: assignment.status, now: new Date() }),
    assessment: assignment.course.assessment
      ? {
          type: assignment.course.assessment.type,
          maxAttempts: assignment.course.assessment.maxAttempts,
          timeLimitMinutes: assignment.course.assessment.timeLimitMinutes,
          unlocked: progress.progressPct === 100 && assignment.status !== "COMPLETED",
          attemptsLeft: attemptsLeft({
            maxAttempts: assignment.course.assessment.maxAttempts,
            attemptsBonus: assignment.attemptsBonus,
            attemptsUsed: assignment.attemptsUsed,
          }),
          inProgressAttemptId: assignment.attempts[0]?.id ?? null,
        }
      : null,
  };
}

export async function markViewed(actor: Actor, assignmentId: string, contentId: string) {
  const assignment = await prisma.assignment.findUnique({
    where: { id: assignmentId },
    include: { course: { include: { contents: { where: { id: contentId, active: true } } } } },
  });
  if (!assignment || assignment.userId !== actor.id) {
    throw new AppError("NOT_FOUND", "Training not found");
  }
  if (assignment.status === "REMOVED" || assignment.status === "CANCELLED") {
    throw new AppError("BUSINESS_RULE", "Your manager removed this training", { code: "ASSIGNMENT_NOT_ACTIVE" });
  }
  if (assignment.course.contents.length === 0) {
    throw new AppError("NOT_FOUND", "Content not found");
  }
  await prisma.contentProgress.upsert({
    where: { assignmentId_contentId: { assignmentId, contentId } },
    update: {},
    create: { assignmentId, contentId },
  });
  if (assignment.status === "ASSIGNED") {
    await prisma.assignment.update({
      where: { id: assignment.id },
      data: { status: "IN_PROGRESS", startedAt: assignment.startedAt ?? new Date() },
    });
  }
  return { viewed: true };
}
