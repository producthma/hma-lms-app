export type AssignmentMetricRow = {
  status: string;
  createdAt: Date;
  completedAt: Date | null;
  deadline: Date | null;
  bestScorePct: number | null;
};

export function inPeriod(value: Date, from: Date, to: Date): boolean {
  return value.getTime() >= from.getTime() && value.getTime() <= to.getTime();
}

export function completionRate(rows: AssignmentMetricRow[], from: Date, to: Date): number | null {
  const scoped = rows.filter((row) => inPeriod(row.createdAt, from, to) && row.status !== "REMOVED" && row.status !== "CANCELLED");
  const done = scoped.filter((row) => row.status === "COMPLETED").length;
  const failed = scoped.filter((row) => row.status === "FAILED").length;
  const active = scoped.filter((row) => row.status === "ASSIGNED" || row.status === "IN_PROGRESS" || row.status === "PENDING_REVIEW").length;
  const denom = done + failed + active;
  return denom === 0 ? null : round2((done / denom) * 100);
}

export function onTimeRate(rows: AssignmentMetricRow[]): number | null {
  const completed = rows.filter((row) => row.status === "COMPLETED" && row.deadline && row.completedAt);
  if (completed.length === 0) {
    return null;
  }
  const onTime = completed.filter((row) => (row.completedAt as Date).getTime() <= (row.deadline as Date).getTime()).length;
  return round2((onTime / completed.length) * 100);
}

export function averageBestScore(rows: AssignmentMetricRow[], from: Date, to: Date): number | null {
  const scores = rows
    .filter((row) => row.status === "COMPLETED" && row.completedAt && inPeriod(row.completedAt, from, to) && row.bestScorePct != null)
    .map((row) => row.bestScorePct as number);
  if (scores.length === 0) {
    return null;
  }
  return round2(scores.reduce((sum, score) => sum + score, 0) / scores.length);
}

export function passRate(attempts: { status: string; passed: boolean | null }[]): number | null {
  const graded = attempts.filter((attempt) => attempt.status === "GRADED");
  if (graded.length === 0) {
    return null;
  }
  return round2((graded.filter((attempt) => attempt.passed).length / graded.length) * 100);
}

export function statusShare(statuses: Array<"ON_TRACK" | "AT_RISK" | "CRITICAL">): {
  onTrack: number;
  atRisk: number;
  critical: number;
  total: number;
} {
  const total = statuses.length;
  const share = (status: "ON_TRACK" | "AT_RISK" | "CRITICAL") =>
    total === 0 ? 0 : round2((statuses.filter((item) => item === status).length / total) * 100);
  return { onTrack: share("ON_TRACK"), atRisk: share("AT_RISK"), critical: share("CRITICAL"), total };
}

export function isActiveLearner(input: {
  status: string;
  assignments: { startedAt: Date | null; completedAt: Date | null }[];
  now: Date;
}): boolean {
  if (input.status !== "ACTIVE") {
    return false;
  }
  const cutoff = input.now.getTime() - 90 * 86_400_000;
  return input.assignments.some((assignment) => {
    const started = assignment.startedAt?.getTime() ?? 0;
    const completed = assignment.completedAt?.getTime() ?? 0;
    return started >= cutoff || completed >= cutoff;
  });
}

export function needsTraining(input: {
  latestStatus: string | null;
  mappedCourseCount: number;
  hasAssignmentSinceCycle: boolean;
}): boolean {
  return input.latestStatus === "CRITICAL" && input.mappedCourseCount > 0 && !input.hasAssignmentSinceCycle;
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}
