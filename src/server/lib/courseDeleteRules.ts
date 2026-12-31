import { isOverdue, type AssignmentStatusName } from "@/server/lib/trainingRules";

export type CourseDeleteAssignment = {
  id: string;
  userId: string;
  status: AssignmentStatusName;
  startedAt: Date | null;
  completedAt: Date | null;
  attemptsUsed: number;
  deadline: Date | null;
  progressCount: number;
  attemptCount: number;
  submissionCount: number;
  reviewCount: number;
  hasImpact: boolean;
};

export type CourseDeleteCounts = {
  contentItems: number;
  questions: number;
  kpiLinks: number;
  assignments: number;
  untouchedAssignments: number;
  people: number;
  blockingAssignments: number;
  inProgress: number;
  completed: number;
  failed: number;
  pendingReview: number;
  overdueWithProgress: number;
  withAttempts: number;
  withSubmissions: number;
  withReviews: number;
  historyAssignments: number;
};

export type CourseDeletePreview = {
  deletable: boolean;
  reason: string | null;
  counts: CourseDeleteCounts;
};

export function isUntouchedAssignment(assignment: CourseDeleteAssignment): boolean {
  return (
    assignment.status === "ASSIGNED" &&
    assignment.startedAt == null &&
    assignment.completedAt == null &&
    assignment.attemptsUsed === 0 &&
    assignment.progressCount === 0 &&
    assignment.attemptCount === 0 &&
    assignment.submissionCount === 0 &&
    assignment.reviewCount === 0 &&
    !assignment.hasImpact
  );
}

export function summarizeCourseDelete(input: {
  contentItems: number;
  questions: number;
  kpiLinks: number;
  assignments: CourseDeleteAssignment[];
  now: Date;
}): CourseDeletePreview {
  const untouched = input.assignments.filter(isUntouchedAssignment);
  const blocking = input.assignments.filter((assignment) => !isUntouchedAssignment(assignment));
  const people = new Set(untouched.map((assignment) => assignment.userId)).size;
  const counts: CourseDeleteCounts = {
    contentItems: input.contentItems,
    questions: input.questions,
    kpiLinks: input.kpiLinks,
    assignments: input.assignments.length,
    untouchedAssignments: untouched.length,
    people,
    blockingAssignments: blocking.length,
    inProgress: blocking.filter((assignment) => assignment.status === "IN_PROGRESS").length,
    completed: blocking.filter((assignment) => assignment.status === "COMPLETED").length,
    failed: blocking.filter((assignment) => assignment.status === "FAILED").length,
    pendingReview: blocking.filter((assignment) => assignment.status === "PENDING_REVIEW").length,
    overdueWithProgress: blocking.filter(
      (assignment) =>
        isOverdue({ deadline: assignment.deadline, status: assignment.status, now: input.now }) &&
        (assignment.progressCount > 0 || assignment.startedAt != null),
    ).length,
    withAttempts: blocking.filter((assignment) => assignment.attemptCount > 0 || assignment.attemptsUsed > 0).length,
    withSubmissions: blocking.filter((assignment) => assignment.submissionCount > 0).length,
    withReviews: blocking.filter((assignment) => assignment.reviewCount > 0).length,
    historyAssignments: blocking.filter(
      (assignment) => assignment.status === "REMOVED" || assignment.status === "CANCELLED",
    ).length,
  };
  if (blocking.length === 0) {
    return { deletable: true, reason: null, counts };
  }
  return { deletable: false, reason: courseDeleteBlockMessage(counts), counts };
}

export function courseDeleteBlockMessage(counts: CourseDeleteCounts): string {
  const parts = [
    counts.inProgress > 0 ? `${counts.inProgress} in progress` : null,
    counts.completed > 0 ? `${counts.completed} completed` : null,
    counts.failed > 0 ? `${counts.failed} failed` : null,
    counts.pendingReview > 0 ? `${counts.pendingReview} pending review` : null,
    counts.overdueWithProgress > 0 ? `${counts.overdueWithProgress} overdue with progress` : null,
    counts.withAttempts > 0 ? `${counts.withAttempts} with quiz attempts` : null,
    counts.withSubmissions > 0 ? `${counts.withSubmissions} with submissions` : null,
    counts.withReviews > 0 ? `${counts.withReviews} with reviews` : null,
    counts.historyAssignments > 0 ? `${counts.historyAssignments} removed or cancelled` : null,
  ].filter((part): part is string => part != null);
  const detail = parts.length > 0 ? ` (${parts.join(", ")})` : "";
  const noun = counts.blockingAssignments === 1 ? "assignment has" : "assignments have";
  return `This course cannot be deleted because ${counts.blockingAssignments} ${noun} already been started${detail}. Archive the course instead.`;
}

export function notificationPointsAtAssignment(
  notice: { link: string | null; dedupeKey: string | null },
  assignmentId: string,
): boolean {
  if (notice.link === `/training/${assignmentId}`) {
    return true;
  }
  return Boolean(notice.dedupeKey && notice.dedupeKey.includes(assignmentId));
}

export function autoAssignNoticeKeys(scoreId: string): string[] {
  return [`ASSIGNMENT_CREATED:${scoreId}`, `ASSIGNMENT_CREATED_MANAGER:${scoreId}`];
}
