import { previousCycleKey, currentCycleKey, type KpiFrequency } from "@/server/lib/cycles";

export type ScoreSnap = {
  id: string;
  cycleKey: string;
  achievementPct: number;
  thresholdAtTime: number;
  status: "ON_TRACK" | "AT_RISK" | "CRITICAL";
};

export type AutoAssignSkip = {
  courseId: string | null;
  reason: "INACTIVE" | "ARCHIVED_KPI" | "EXCLUDED" | "NOT_CRITICAL" | "NO_STREAK" | "STALE_CYCLE" | "NOT_PUBLISHED" | "ALREADY_ACTIVE" | "ALREADY_ASSIGNED_FOR_SCORE";
};

export type AutoAssignPlan = {
  assignCourseIds: string[];
  skipped: AutoAssignSkip[];
};

export function planAutoAssign(input: {
  kpiStatus: "ACTIVE" | "ARCHIVED";
  userStatus: "ACTIVE" | "INACTIVE";
  excluded: boolean;
  frequency: KpiFrequency;
  consecutiveCycles: number;
  latest: ScoreSnap | null;
  recent: ScoreSnap[];
  courses: { id: string; status: "DRAFT" | "PUBLISHED" | "ARCHIVED" }[];
  activeCourseIds: string[];
  assignedForScoreCourseIds: string[];
  now: Date;
  staleCycles?: number;
}): AutoAssignPlan {
  if (!input.latest) {
    return { assignCourseIds: [], skipped: [{ courseId: null, reason: "NOT_CRITICAL" }] };
  }
  if (input.userStatus !== "ACTIVE") {
    return { assignCourseIds: [], skipped: [{ courseId: null, reason: "INACTIVE" }] };
  }
  if (input.kpiStatus !== "ACTIVE") {
    return { assignCourseIds: [], skipped: [{ courseId: null, reason: "ARCHIVED_KPI" }] };
  }
  if (input.excluded) {
    return { assignCourseIds: [], skipped: [{ courseId: null, reason: "EXCLUDED" }] };
  }
  if (input.latest.status !== "CRITICAL") {
    return { assignCourseIds: [], skipped: [{ courseId: null, reason: "NOT_CRITICAL" }] };
  }
  if (cycleDistance(input.latest.cycleKey, currentCycleKey(input.frequency, input.now)) > (input.staleCycles ?? 2)) {
    return { assignCourseIds: [], skipped: [{ courseId: null, reason: "STALE_CYCLE" }] };
  }
  if (!hasStreak(input.recent, input.latest.cycleKey, input.consecutiveCycles)) {
    return { assignCourseIds: [], skipped: [{ courseId: null, reason: "NO_STREAK" }] };
  }
  const assignCourseIds: string[] = [];
  const skipped: AutoAssignSkip[] = [];
  for (const course of input.courses) {
    if (course.status !== "PUBLISHED") {
      skipped.push({ courseId: course.id, reason: "NOT_PUBLISHED" });
      continue;
    }
    if (input.activeCourseIds.includes(course.id)) {
      skipped.push({ courseId: course.id, reason: "ALREADY_ACTIVE" });
      continue;
    }
    if (input.assignedForScoreCourseIds.includes(course.id)) {
      skipped.push({ courseId: course.id, reason: "ALREADY_ASSIGNED_FOR_SCORE" });
      continue;
    }
    assignCourseIds.push(course.id);
  }
  return { assignCourseIds, skipped };
}

export function overloaded(activeCount: number, warnAt: number): boolean {
  return activeCount > warnAt;
}

function hasStreak(recent: ScoreSnap[], latestKey: string, needed: number): boolean {
  if (recent.length < needed) {
    return false;
  }
  let expected = latestKey;
  for (let index = 0; index < needed; index += 1) {
    const score = recent[index];
    if (!score || score.cycleKey !== expected || score.achievementPct >= score.thresholdAtTime) {
      return false;
    }
    expected = previousCycleKey(expected);
  }
  return true;
}

function cycleDistance(scoreCycle: string, current: string): number {
  let key = current;
  for (let steps = 0; steps <= 36; steps += 1) {
    if (key === scoreCycle) {
      return steps;
    }
    key = previousCycleKey(key);
  }
  return Number.POSITIVE_INFINITY;
}
