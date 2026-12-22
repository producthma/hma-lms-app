export const ACTIVE_ASSIGNMENT_STATUSES = ["ASSIGNED", "IN_PROGRESS", "PENDING_REVIEW"] as const;
export const TIME_LIMIT_TOLERANCE_MS = 30_000;
export const MAX_SUBMISSION_BYTES = 20 * 1024 * 1024;
export const ALLOWED_SUBMISSION_EXTENSIONS = ["pdf", "doc", "docx", "png", "jpg", "jpeg", "zip"] as const;

export type AssignmentStatusName =
  | "ASSIGNED"
  | "IN_PROGRESS"
  | "PENDING_REVIEW"
  | "COMPLETED"
  | "FAILED"
  | "REMOVED"
  | "CANCELLED";

export type GradedQuestion = {
  id: string;
  points: number;
  correctOptionId: string;
  options: { id: string; text: string }[];
};

export function isActiveAssignment(status: AssignmentStatusName): boolean {
  return (ACTIVE_ASSIGNMENT_STATUSES as readonly string[]).includes(status);
}

export function isOverdue(input: { deadline: Date | null; status: AssignmentStatusName; now: Date }): boolean {
  return Boolean(
    input.deadline && input.deadline.getTime() < input.now.getTime() && (input.status === "ASSIGNED" || input.status === "IN_PROGRESS"),
  );
}

export function isLate(input: { deadline: Date | null; completedAt: Date | null }): boolean {
  return Boolean(input.deadline && input.completedAt && input.completedAt.getTime() > input.deadline.getTime());
}

export function allowedAttempts(maxAttempts: number, attemptsBonus: number): number {
  return maxAttempts + attemptsBonus;
}

export function attemptsLeft(input: { maxAttempts: number; attemptsBonus: number; attemptsUsed: number }): number {
  return Math.max(0, allowedAttempts(input.maxAttempts, input.attemptsBonus) - input.attemptsUsed);
}

export type StartDecision = "start" | "resume" | "locked" | "exhausted" | "completed" | "inactive";

export function startDecision(input: {
  status: AssignmentStatusName;
  progressPct: number;
  attemptsUsed: number;
  maxAttempts: number;
  attemptsBonus: number;
  hasInProgressAttempt: boolean;
}): StartDecision {
  if (input.status === "REMOVED" || input.status === "CANCELLED") {
    return "inactive";
  }
  if (input.status === "COMPLETED") {
    return "completed";
  }
  if (input.progressPct < 100) {
    return "locked";
  }
  if (input.hasInProgressAttempt) {
    return "resume";
  }
  if (attemptsLeft(input) <= 0) {
    return "exhausted";
  }
  return "start";
}

export function gradeQuiz(
  questions: GradedQuestion[],
  answers: Record<string, string>,
  passPct: number,
): { scorePct: number; passed: boolean; wrongIds: string[] } {
  const total = questions.reduce((sum, question) => sum + question.points, 0);
  const earned = questions.reduce((sum, question) => {
    const chosen = answers[question.id];
    const known = question.options.some((option) => option.id === chosen);
    return known && chosen === question.correctOptionId ? sum + question.points : sum;
  }, 0);
  const scorePct = total === 0 ? 0 : round2((earned / total) * 100);
  return {
    scorePct,
    passed: scorePct >= passPct,
    wrongIds: questions.filter((question) => answers[question.id] !== question.correctOptionId).map((question) => question.id),
  };
}

export function statusAfterGrade(input: {
  passed: boolean;
  attemptsUsed: number;
  maxAttempts: number;
  attemptsBonus: number;
}): "COMPLETED" | "IN_PROGRESS" | "FAILED" {
  if (input.passed) {
    return "COMPLETED";
  }
  return attemptsLeft(input) > 0 ? "IN_PROGRESS" : "FAILED";
}

export function bestScore(scores: Array<number | null>): number | null {
  const values = scores.filter((score): score is number => score != null);
  return values.length === 0 ? null : Math.max(...values);
}

export function attemptExpired(startedAt: Date, timeLimitMinutes: number | null, now: Date): boolean {
  if (timeLimitMinutes == null) {
    return false;
  }
  return now.getTime() > startedAt.getTime() + timeLimitMinutes * 60_000 + TIME_LIMIT_TOLERANCE_MS;
}

export function mergeAnswers(saved: Record<string, string>, incoming: Record<string, string>): Record<string, string> {
  return { ...saved, ...incoming };
}

export function resetAttemptAllowance(maxAttempts: number, attemptsBonus: number): { attemptsBonus: number; status: "IN_PROGRESS" } {
  return { attemptsBonus: attemptsBonus + maxAttempts, status: "IN_PROGRESS" };
}

const ALLOWED_SUBMISSION_TYPES = [
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "image/png",
  "image/jpeg",
  "application/zip",
  "application/x-zip-compressed",
  "application/octet-stream",
  "",
];

export function validateSubmissionFile(fileName: string, size: number, contentType = ""): { ok: true } | { ok: false; message: string } {
  const extension = fileName.split(".").pop()?.toLowerCase() ?? "";
  if (!ALLOWED_SUBMISSION_EXTENSIONS.includes(extension as (typeof ALLOWED_SUBMISSION_EXTENSIONS)[number])) {
    return { ok: false, message: "Upload a pdf, doc, docx, png, jpg, or zip file." };
  }
  if (contentType && !ALLOWED_SUBMISSION_TYPES.includes(contentType)) {
    return { ok: false, message: "That file type is not allowed." };
  }
  if (size > MAX_SUBMISSION_BYTES) {
    return { ok: false, message: "The file must be 20 MB or smaller." };
  }
  return { ok: true };
}

export function safeSubmissionName(fileName: string): string {
  const base = fileName.split(/[/\\]/).pop() ?? "upload";
  return base.replace(/[^a-zA-Z0-9._-]/g, "_") || "upload";
}

export function canReadSubmission(actor: { id: string; role: "EMPLOYEE" | "MANAGER" | "ADMIN" }, owner: { id: string; managerId: string | null }): boolean {
  if (actor.role === "ADMIN") {
    return true;
  }
  if (actor.id === owner.id) {
    return true;
  }
  return actor.role === "MANAGER" && owner.managerId === actor.id;
}

export function canGradeSubmission(actor: { id: string; role: "EMPLOYEE" | "MANAGER" | "ADMIN" }, owner: { id: string; managerId: string | null }): boolean {
  if (actor.id === owner.id) {
    return false;
  }
  if (actor.role === "ADMIN") {
    return true;
  }
  return actor.role === "MANAGER" && owner.managerId === actor.id;
}

export function previousCompletion(rows: { courseId: string; status: AssignmentStatusName; completedAt: Date | null }[], courseId: string): Date | null {
  const dates = rows
    .filter((row) => row.courseId === courseId && row.status === "COMPLETED" && row.completedAt)
    .map((row) => row.completedAt as Date);
  if (dates.length === 0) {
    return null;
  }
  return dates.sort((left, right) => right.getTime() - left.getTime())[0] ?? null;
}

export function shuffleWithSeed<T>(items: T[], seed: string): T[] {
  const copy = [...items];
  let state = hashSeed(seed);
  for (let index = copy.length - 1; index > 0; index -= 1) {
    state = (state * 1664525 + 1013904223) >>> 0;
    const swap = state % (index + 1);
    const current = copy[index];
    copy[index] = copy[swap] as T;
    copy[swap] = current as T;
  }
  return copy;
}

export function endOfZonedDay(date: string, timeZone = "Asia/Kolkata"): Date {
  const [year, month, day] = date.split("-").map(Number);
  let utc = Date.UTC(year, month - 1, day, 23, 59, 59);
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23",
    }).formatToParts(new Date(utc));
    const value = (type: string) => Number(parts.find((part) => part.type === type)?.value);
    const actual = Date.UTC(value("year"), value("month") - 1, value("day"), value("hour"), value("minute"), value("second"));
    utc += Date.UTC(year, month - 1, day, 23, 59, 59) - actual;
  }
  return new Date(utc);
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function hashSeed(seed: string): number {
  let hash = 2166136261;
  for (let index = 0; index < seed.length; index += 1) {
    hash ^= seed.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}
