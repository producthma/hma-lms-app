import { Prisma } from "@prisma/client";

import type { Actor } from "@/server/auth/actor";
import { AppError } from "@/server/lib/errors";
import { prisma } from "@/server/lib/db";
import { getPassPct } from "@/server/lib/settings";
import { createStorage } from "@/server/lib/storage";
import { contentProgress } from "@/server/lib/courseRules";
import { createImpactOnCompletion } from "@/server/services/impact.service";
import { notify } from "@/server/services/notification.service";
import {
  attemptExpired,
  bestScore,
  canGradeSubmission,
  gradeQuiz,
  mergeAnswers,
  shuffleWithSeed,
  startDecision,
  statusAfterGrade,
  safeSubmissionName,
  validateSubmissionFile,
  type GradedQuestion,
} from "@/server/lib/trainingRules";

const activeAssignment = ["ASSIGNED", "IN_PROGRESS", "PENDING_REVIEW"] as const;

export async function startAttempt(actor: Actor, assignmentId: string, now = new Date()) {
  const assignment = await loadOwned(actor, assignmentId);
  assertActive(assignment.status);
  const progress = contentProgress(
    assignment.progress.map((item) => item.contentId),
    assignment.course.contents.map((item) => item.id),
  );
  const open = assignment.attempts.find((attempt) => attempt.status === "IN_PROGRESS");
  const decision = startDecision({
    status: assignment.status,
    progressPct: progress.progressPct,
    attemptsUsed: assignment.attemptsUsed,
    maxAttempts: assignment.course.assessment?.maxAttempts ?? 0,
    attemptsBonus: assignment.attemptsBonus,
    hasInProgressAttempt: Boolean(open),
  });
  if (decision === "locked") {
    throw new AppError("BUSINESS_RULE", "Complete all content to unlock the assessment");
  }
  if (decision === "completed") {
    throw new AppError("BUSINESS_RULE", "This training is already complete. Enrol again if you want a refresher.");
  }
  if (decision === "exhausted") {
    throw new AppError("BUSINESS_RULE", "No attempts left. Ask your manager to reset attempts.");
  }
  if (decision === "resume" && open) {
    await expireIfNeeded(actor, open.id, now);
    return presentAttempt(actor, open.id);
  }
  const assessment = assignment.course.assessment;
  if (!assessment) {
    throw new AppError("BUSINESS_RULE", "This course has no assessment");
  }
  const passPctAtStart = await getPassPct();
  const questionIds = shuffleWithSeed(
    assessment.questions.filter((question) => question.active).map((question) => question.id),
    `${assignment.id}:${assignment.attemptsUsed + 1}`,
  );
  const created = await prisma.$transaction(async (tx) => {
    const updated = await tx.assignment.updateMany({
      where: { id: assignment.id, attemptsUsed: assignment.attemptsUsed, status: { in: [...activeAssignment, "FAILED"] } },
      data: {
        attemptsUsed: { increment: 1 },
        status: "IN_PROGRESS",
        startedAt: assignment.startedAt ?? now,
      },
    });
    if (updated.count === 0) {
      throw new AppError("CONFLICT", "The attempt could not be started. Refresh and try again.");
    }
    return tx.assessmentAttempt.create({
      data: {
        assignmentId: assignment.id,
        attemptNo: assignment.attemptsUsed + 1,
        passPctAtStart,
        status: "IN_PROGRESS",
        startedAt: now,
        questionIds,
        answers: {},
      },
    });
  });
  return presentAttempt(actor, created.id);
}

export async function saveAnswers(actor: Actor, attemptId: string, answers: Record<string, string>, now = new Date()) {
  const attempt = await ownedAttempt(actor, attemptId);
  assertActive(attempt.assignment.status);
  if (attempt.status !== "IN_PROGRESS") {
    throw new AppError("BUSINESS_RULE", "This attempt has already been submitted");
  }
  if (attemptExpired(attempt.startedAt, attempt.assignment.course.assessment?.timeLimitMinutes ?? null, now)) {
    await gradeExpired(actor, attempt.id, now);
    throw new AppError("BUSINESS_RULE", "Time is up. The saved answers were submitted.");
  }
  const merged = mergeAnswers(asAnswers(attempt.answers), answers);
  await prisma.assessmentAttempt.update({ where: { id: attempt.id }, data: { answers: merged } });
  return { id: attempt.id, answers: merged };
}

export async function submitAttempt(
  actor: Actor,
  attemptId: string,
  input: { answers?: Record<string, string>; text?: string; file?: { name: string; type: string; bytes: Buffer } },
  now = new Date(),
) {
  const attempt = await ownedAttempt(actor, attemptId);
  assertActive(attempt.assignment.status);
  if (attempt.status !== "IN_PROGRESS") {
    return resultView(actor, attempt.id);
  }
  const limit = attempt.assignment.course.assessment?.timeLimitMinutes ?? null;
  if (attemptExpired(attempt.startedAt, limit, now)) {
    return gradeExpired(actor, attempt.id, now);
  }
  const type = attempt.assignment.course.assessment?.type;
  if (type === "SUBMISSION") {
    return submitFile(attempt, input, now);
  }
  const answers = mergeAnswers(asAnswers(attempt.answers), input.answers ?? {});
  return gradeQuizAttempt(attempt.id, answers, now, false);
}

export async function getAttempt(actor: Actor, attemptId: string, now = new Date()) {
  const attempt = await readableAttempt(actor, attemptId);
  if (attempt.assignment.userId === actor.id && attempt.status === "IN_PROGRESS" && attemptExpired(attempt.startedAt, attempt.assignment.course.assessment?.timeLimitMinutes ?? null, now)) {
    return gradeExpired(actor, attempt.id, now);
  }
  return resultView(actor, attempt.id);
}

export async function listReviews(actor: Actor) {
  assertReviewer(actor);
  const rows = await prisma.assessmentAttempt.findMany({
    where: {
      status: "SUBMITTED",
      assignment:
        actor.role === "ADMIN"
          ? {
              user: {
                OR: [{ managerId: null }, { manager: { status: { not: "ACTIVE" } } }],
              },
            }
          : { user: { managerId: actor.id } },
    },
    include: {
      assignment: { include: { user: { select: { id: true, name: true } }, course: { select: { title: true } } } },
    },
    orderBy: { submittedAt: "asc" },
  });
  return rows.map((row) => ({
    id: row.id,
    submittedAt: row.submittedAt,
    user: row.assignment.user,
    courseTitle: row.assignment.course.title,
  }));
}

export async function gradeSubmission(actor: Actor, attemptId: string, scorePct: number, feedback?: string) {
  if (scorePct < 0 || scorePct > 100) {
    throw new AppError("VALIDATION_ERROR", "Score must be from 0 to 100");
  }
  const attempt = await prisma.assessmentAttempt.findUnique({
    where: { id: attemptId },
    include: { assignment: { include: { user: { select: { id: true, name: true, managerId: true } }, course: { select: { title: true } } } } },
  });
  if (!attempt || attempt.status === "IN_PROGRESS") {
    throw new AppError("NOT_FOUND", "Submission not found");
  }
  if (!canGradeSubmission(actor, attempt.assignment.user)) {
    throw new AppError("FORBIDDEN", "You cannot grade this submission");
  }
  if (attempt.status === "GRADED") {
    throw new AppError("CONFLICT", "This submission has already been graded");
  }
  const passPct = await getPassPct();
  const passed = scorePct >= passPct;
  await prisma.$transaction(async (tx) => {
    const claimed = await tx.assessmentAttempt.updateMany({
      where: { id: attempt.id, status: "SUBMITTED" },
      data: { status: "GRADED", scorePct: new Prisma.Decimal(scorePct), passed, reviewFeedback: feedback ?? null, reviewedById: actor.id, reviewedAt: new Date() },
    });
    if (claimed.count === 0) {
      throw new AppError("CONFLICT", "This submission has already been graded");
    }
    await applyGrade(tx, attempt.assignmentId, passed, scorePct);
    await tx.auditLog.create({
      data: {
        actorId: actor.id,
        action: "SUBMISSION_GRADED",
        entityType: "AssessmentAttempt",
        entityId: attempt.id,
        after: { scorePct, passed },
      },
    });
  });
  await notify({
    userId: attempt.assignment.userId,
    type: "ASSESSMENT_RESULT",
    title: passed ? "Assessment passed" : "Assessment result",
    body: `${attempt.assignment.course.title}: ${scorePct}%`,
    link: `/assessments/${attempt.id}`,
    dedupeKey: `ASSESSMENT_RESULT:${attempt.id}`,
  });
  return { id: attempt.id, scorePct, passed };
}

async function submitFile(
  attempt: Awaited<ReturnType<typeof ownedAttempt>>,
  input: { text?: string; file?: { name: string; type: string; bytes: Buffer } },
  now: Date,
) {
  if (!input.text?.trim() && !input.file) {
    throw new AppError("VALIDATION_ERROR", "Add a note or a file before submitting");
  }
  let fileKey: string | null = null;
  let fileName: string | null = null;
  if (input.file) {
    const check = validateSubmissionFile(input.file.name, input.file.bytes.length, input.file.type);
    if (!check.ok) {
      throw new AppError("VALIDATION_ERROR", check.message);
    }
    const safeName = safeSubmissionName(input.file.name);
    fileKey = `submissions/${attempt.id}/${safeName}`;
    fileName = safeName;
    await createStorage().put(fileKey, input.file.bytes, input.file.type || "application/octet-stream");
  }
  await prisma.assessmentAttempt.update({
    where: { id: attempt.id },
    data: {
      status: "SUBMITTED",
      submittedAt: now,
      submissionText: input.text?.trim() || null,
      submissionFileKey: fileKey,
      submissionFileName: fileName,
    },
  });
  await prisma.assignment.update({ where: { id: attempt.assignmentId }, data: { status: "PENDING_REVIEW" } });
  const managerId = attempt.assignment.user.managerId;
  const reviewers = managerId
    ? [managerId]
    : (await prisma.user.findMany({ where: { role: "ADMIN", status: "ACTIVE" }, select: { id: true } })).map((user) => user.id);
  for (const userId of reviewers) {
    await notify({
      userId,
      type: "SUBMISSION_PENDING_REVIEW",
      title: "Submission to review",
      body: `${attempt.assignment.user.name} submitted ${attempt.assignment.course.title}.`,
      link: `/manager/reviews/${attempt.id}`,
      dedupeKey: `SUBMISSION_PENDING_REVIEW:${attempt.id}:${userId}`,
    });
  }
  return resultView({ id: attempt.assignment.userId, role: "EMPLOYEE", departmentId: null }, attempt.id);
}

async function gradeExpired(actor: Actor, attemptId: string, now: Date) {
  const attempt = await prisma.assessmentAttempt.findUniqueOrThrow({ where: { id: attemptId } });
  if (attempt.status !== "IN_PROGRESS") {
    return resultView(actor, attemptId);
  }
  return gradeQuizAttempt(attemptId, asAnswers(attempt.answers), now, false);
}

async function gradeQuizAttempt(attemptId: string, answers: Record<string, string>, now: Date, expired: boolean) {
  const attempt = await prisma.assessmentAttempt.findUniqueOrThrow({
    where: { id: attemptId },
    include: { assignment: { include: { course: { include: { assessment: { include: { questions: true } } } }, user: true } } },
  });
  const questions = questionsFor(attempt.questionIds, attempt.assignment.course.assessment?.questions ?? []);
  const graded = gradeQuiz(questions, answers, attempt.passPctAtStart);
  const next = statusAfterGrade({
    passed: graded.passed,
    attemptsUsed: attempt.assignment.attemptsUsed,
    maxAttempts: attempt.assignment.course.assessment?.maxAttempts ?? 0,
    attemptsBonus: attempt.assignment.attemptsBonus,
  });
  await prisma.$transaction(async (tx) => {
    await tx.assessmentAttempt.update({
      where: { id: attempt.id },
      data: {
        status: "GRADED",
        answers,
        submittedAt: attempt.submittedAt ?? now,
        scorePct: new Prisma.Decimal(graded.scorePct),
        passed: graded.passed,
      },
    });
    await applyGrade(tx, attempt.assignmentId, graded.passed, graded.scorePct, next);
  });
  await notify({
    userId: attempt.assignment.userId,
    type: "ASSESSMENT_RESULT",
    title: graded.passed ? "Assessment passed" : "Assessment result",
    body: `${attempt.assignment.course.title}: ${graded.scorePct}%`,
    link: `/assessments/${attempt.id}`,
    dedupeKey: `ASSESSMENT_RESULT:${attempt.id}`,
  });
  if (next === "FAILED") {
    const managerId = attempt.assignment.user.managerId;
    const recipients = managerId
      ? [managerId]
      : (await prisma.user.findMany({ where: { role: "ADMIN", status: "ACTIVE" }, select: { id: true } })).map((user) => user.id);
    for (const userId of recipients) {
      await notify({
        userId,
        type: "TRAINING_FAILED",
        title: "Training failed",
        body: `${attempt.assignment.user.name} has no attempts left for ${attempt.assignment.course.title}.`,
        link: "/manager/assignments",
        dedupeKey: `TRAINING_FAILED:${attempt.assignmentId}:${userId}`,
      });
    }
  }
  void expired;
  return resultView({ id: attempt.assignment.userId, role: "EMPLOYEE", departmentId: null }, attempt.id);
}

async function applyGrade(tx: Prisma.TransactionClient, assignmentId: string, passed: boolean, scorePct: number, forced?: "COMPLETED" | "IN_PROGRESS" | "FAILED") {
  const assignment = await tx.assignment.findUniqueOrThrow({
    where: { id: assignmentId },
    include: { attempts: { select: { scorePct: true } }, course: { include: { assessment: true } } },
  });
  const next = forced ?? statusAfterGrade({
    passed,
    attemptsUsed: assignment.attemptsUsed,
    maxAttempts: assignment.course.assessment?.maxAttempts ?? 0,
    attemptsBonus: assignment.attemptsBonus,
  });
  const scores = assignment.attempts.map((attempt) => (attempt.scorePct == null ? null : Number(attempt.scorePct)));
  await tx.assignment.update({
    where: { id: assignmentId },
    data: {
      status: next,
      completedAt: next === "COMPLETED" ? new Date() : null,
      bestScorePct: new Prisma.Decimal(bestScore([...scores, scorePct]) ?? scorePct),
    },
  });
  if (next === "COMPLETED") {
    await createImpactOnCompletion(tx, assignmentId);
  }
}

async function presentAttempt(actor: Actor, attemptId: string) {
  return resultView(actor, attemptId);
}

async function resultView(actor: Actor, attemptId: string) {
  const attempt = await prisma.assessmentAttempt.findUniqueOrThrow({
    where: { id: attemptId },
    include: {
      assignment: {
        include: {
          user: { select: { id: true, managerId: true } },
          course: { include: { assessment: { include: { questions: true } } } },
        },
      },
    },
  });
  const reveal = attempt.assignment.status === "COMPLETED";
  const questions = questionsFor(attempt.questionIds, attempt.assignment.course.assessment?.questions ?? []).map((question) => ({
    id: question.id,
    points: question.points,
    text: question.text,
    options: shuffleWithSeed(question.options, `${attempt.id}:${question.id}`),
    correctOptionId: reveal ? question.correctOptionId : undefined,
    wrong: attempt.status === "GRADED" ? asAnswers(attempt.answers)[question.id] !== question.correctOptionId : undefined,
  }));
  return {
    id: attempt.id,
    assignmentId: attempt.assignmentId,
    status: attempt.status,
    attemptNo: attempt.attemptNo,
    passPctAtStart: attempt.passPctAtStart,
    startedAt: attempt.startedAt,
    submittedAt: attempt.submittedAt,
    scorePct: attempt.scorePct == null ? null : Number(attempt.scorePct),
    passed: attempt.passed,
    answers: asAnswers(attempt.answers),
    submissionText: attempt.submissionText,
    submissionFileName: attempt.submissionFileName,
    submissionFileKey: attempt.submissionFileKey,
    feedback: attempt.reviewFeedback,
    timeLimitMinutes: attempt.assignment.course.assessment?.timeLimitMinutes ?? null,
    questions: attempt.assignment.course.assessment?.type === "QUIZ" ? questions : [],
    instructions: attempt.assignment.course.assessment?.instructions ?? null,
    assessmentType: attempt.assignment.course.assessment?.type ?? null,
  };
}

function questionsFor(ids: unknown, questions: { id: string; text: string; points: number; correctOptionId: string; options: Prisma.JsonValue; active: boolean }[]): Array<GradedQuestion & { text: string }> {
  const order = Array.isArray(ids) ? ids.filter((id): id is string => typeof id === "string") : [];
  return order.flatMap((id) => {
    const question = questions.find((item) => item.id === id);
    if (!question) {
      return [];
    }
    return [{
      id: question.id,
      text: question.text,
      points: question.points,
      correctOptionId: question.correctOptionId,
      options: asOptions(question.options),
    }];
  });
}

async function loadOwned(actor: Actor, assignmentId: string) {
  const assignment = await prisma.assignment.findUnique({
    where: { id: assignmentId },
    include: {
      progress: true,
      attempts: true,
      course: { include: { contents: { where: { active: true } }, assessment: { include: { questions: true } } } },
    },
  });
  if (!assignment || assignment.userId !== actor.id) {
    throw new AppError("NOT_FOUND", "Training not found");
  }
  return assignment;
}

async function ownedAttempt(actor: Actor, attemptId: string) {
  const attempt = await prisma.assessmentAttempt.findUnique({
    where: { id: attemptId },
    include: { assignment: { include: { user: true, course: { include: { assessment: true } } } } },
  });
  if (!attempt || attempt.assignment.userId !== actor.id) {
    throw new AppError("NOT_FOUND", "Attempt not found");
  }
  return attempt;
}

async function readableAttempt(actor: Actor, attemptId: string) {
  const attempt = await ownedAttempt(actor, attemptId).catch(() => null);
  if (attempt) {
    return attempt;
  }
  const row = await prisma.assessmentAttempt.findUnique({
    where: { id: attemptId },
    include: { assignment: { include: { user: true, course: { include: { assessment: true } } } } },
  });
  if (!row) {
    throw new AppError("NOT_FOUND", "Attempt not found");
  }
  const allowed = actor.role === "ADMIN" || (actor.role === "MANAGER" && row.assignment.user.managerId === actor.id);
  if (!allowed) {
    throw new AppError("NOT_FOUND", "Attempt not found");
  }
  return row;
}

async function expireIfNeeded(actor: Actor, attemptId: string, now: Date) {
  const attempt = await prisma.assessmentAttempt.findUniqueOrThrow({
    where: { id: attemptId },
    include: { assignment: { include: { course: { include: { assessment: true } } } } },
  });
  if (attempt.status === "IN_PROGRESS" && attemptExpired(attempt.startedAt, attempt.assignment.course.assessment?.timeLimitMinutes ?? null, now)) {
    await gradeExpired(actor, attemptId, now);
  }
  return attemptId;
}

function assertActive(status: string) {
  if (status === "REMOVED" || status === "CANCELLED") {
    throw new AppError("BUSINESS_RULE", "Your manager removed this training", { code: "ASSIGNMENT_NOT_ACTIVE" });
  }
}

function assertReviewer(actor: Actor) {
  if (actor.role === "EMPLOYEE") {
    throw new AppError("FORBIDDEN", "Managers and admins review submissions");
  }
}

function asAnswers(value: Prisma.JsonValue | null): Record<string, string> {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return {};
  }
  return Object.fromEntries(Object.entries(value).flatMap(([key, item]) => (typeof item === "string" ? [[key, item]] : [])));
}

function asOptions(value: Prisma.JsonValue): { id: string; text: string }[] {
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
