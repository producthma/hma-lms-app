export type NoticeType =
  | "ASSIGNMENT_CREATED"
  | "ASSIGNMENT_UPDATED"
  | "ASSIGNMENT_REMOVED"
  | "DEADLINE_REMINDER_7D"
  | "DEADLINE_REMINDER_1D"
  | "ASSIGNMENT_OVERDUE"
  | "ASSESSMENT_RESULT"
  | "SUBMISSION_PENDING_REVIEW"
  | "TRAINING_FAILED"
  | "KPI_SCORE_RECORDED"
  | "KPI_NO_COURSE_FOUND"
  | "SYNC_FAILED"
  | "ROLE_CHANGED_ALERT"
  | "WELCOME"
  | "GENERIC";

const PREFERENCE_TYPES = new Set<NoticeType>([
  "KPI_SCORE_RECORDED",
  "ASSIGNMENT_UPDATED",
  "DEADLINE_REMINDER_7D",
  "DEADLINE_REMINDER_1D",
  "ASSESSMENT_RESULT",
]);

export function shouldEmail(input: {
  type: NoticeType;
  emailNotifications: boolean;
  mandatory?: boolean;
}): boolean {
  if (input.type === "ASSIGNMENT_REMOVED" || input.type === "GENERIC" || input.type === "KPI_NO_COURSE_FOUND") {
    return false;
  }
  if (input.type === "ASSIGNMENT_CREATED" && input.mandatory === false) {
    return input.emailNotifications;
  }
  if (PREFERENCE_TYPES.has(input.type)) {
    return input.emailNotifications;
  }
  return true;
}

export function calendarDaysUntil(deadline: Date, now: Date, timeZone = "Asia/Kolkata"): number {
  const day = (value: Date) => new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(value);
  const start = Date.parse(`${day(now)}T00:00:00.000Z`);
  const end = Date.parse(`${day(deadline)}T00:00:00.000Z`);
  return Math.round((end - start) / 86_400_000);
}

export function reminderKind(input: {
  deadline: Date | null;
  status: string;
  now: Date;
}): "DEADLINE_REMINDER_7D" | "DEADLINE_REMINDER_1D" | null {
  if (!input.deadline || input.status === "PENDING_REVIEW") {
    return null;
  }
  if (input.status !== "ASSIGNED" && input.status !== "IN_PROGRESS") {
    return null;
  }
  const days = calendarDaysUntil(input.deadline, input.now);
  if (days === 7) {
    return "DEADLINE_REMINDER_7D";
  }
  if (days === 1) {
    return "DEADLINE_REMINDER_1D";
  }
  return null;
}

export function isNewlyOverdue(input: { deadline: Date | null; status: string; now: Date }): boolean {
  return Boolean(
    input.deadline &&
      input.deadline.getTime() < input.now.getTime() &&
      (input.status === "ASSIGNED" || input.status === "IN_PROGRESS"),
  );
}

export function reminderDedupeKey(kind: "DEADLINE_REMINDER_7D" | "DEADLINE_REMINDER_1D", assignmentId: string, deadline: Date): string {
  const prefix = kind === "DEADLINE_REMINDER_7D" ? "REMINDER_7D" : "REMINDER_1D";
  return `${prefix}:${assignmentId}:${deadline.toISOString()}`;
}

export function issueFingerprint(issues: { code: string; tab: string; rowKey: string | null; message: string }[]): string {
  return issues
    .map((issue) => `${issue.tab}|${issue.code}|${issue.rowKey ?? ""}|${issue.message}`)
    .sort()
    .join("\n");
}
