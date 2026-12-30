import { currentCycleKey, previousCycleKey, type KpiFrequency } from "@/server/lib/cycles";
import { orderLinkedCourses, pickLibraryMatch, type MatchableCourse } from "@/server/lib/courseMatch";
import { missedPersonalTarget } from "@/server/lib/personKpiRules";

export type ScoreSnap = {
  id: string;
  cycleKey: string;
  achievementPct: number;
  thresholdAtTime: number;
  status: "ON_TRACK" | "AT_RISK" | "CRITICAL";
};

export type AutoAssignSkip = {
  courseId: string | null;
  reason:
    | "INACTIVE"
    | "ARCHIVED_KPI"
    | "NOT_ASSIGNED"
    | "NOT_MISSED"
    | "STALE_CYCLE"
    | "ALREADY_ASSIGNED_FOR_KPI_MONTH"
    | "NO_COURSE"
    | "NOT_PUBLISHED"
    | "ALREADY_HAS";
};

export type LinkedCourse = {
  id: string;
  status: "DRAFT" | "PUBLISHED" | "ARCHIVED";
  courseCode: string;
  title: string;
};

export type AutoAssignPlan = {
  assignCourseIds: string[];
  skipped: AutoAssignSkip[];
  noCourse: boolean;
};

export function planAutoAssign(input: {
  kpiStatus: "ACTIVE" | "ARCHIVED";
  userStatus: "ACTIVE" | "INACTIVE";
  assigned: boolean;
  frequency: KpiFrequency;
  score: ScoreSnap | null;
  linkedCourses: LinkedCourse[];
  libraryCourses: MatchableCourse[];
  heldCourseIds: string[];
  alreadyAutoForScore: boolean;
  kpiName: string;
  kpiDescription: string | null;
  now: Date;
  applyStaleness: boolean;
  staleCycles?: number;
}): AutoAssignPlan {
  if (!input.score) {
    return { assignCourseIds: [], skipped: [{ courseId: null, reason: "NOT_MISSED" }], noCourse: false };
  }
  if (input.userStatus !== "ACTIVE") {
    return { assignCourseIds: [], skipped: [{ courseId: null, reason: "INACTIVE" }], noCourse: false };
  }
  if (input.kpiStatus !== "ACTIVE") {
    return { assignCourseIds: [], skipped: [{ courseId: null, reason: "ARCHIVED_KPI" }], noCourse: false };
  }
  if (!input.assigned) {
    return { assignCourseIds: [], skipped: [{ courseId: null, reason: "NOT_ASSIGNED" }], noCourse: false };
  }
  if (!missedPersonalTarget(input.score.achievementPct)) {
    return { assignCourseIds: [], skipped: [{ courseId: null, reason: "NOT_MISSED" }], noCourse: false };
  }
  if (
    input.applyStaleness &&
    cycleDistance(input.score.cycleKey, currentCycleKey(input.frequency, input.now)) > (input.staleCycles ?? 2)
  ) {
    return { assignCourseIds: [], skipped: [{ courseId: null, reason: "STALE_CYCLE" }], noCourse: false };
  }
  if (input.alreadyAutoForScore) {
    return {
      assignCourseIds: [],
      skipped: [{ courseId: null, reason: "ALREADY_ASSIGNED_FOR_KPI_MONTH" }],
      noCourse: false,
    };
  }

  const skipped: AutoAssignSkip[] = [];
  for (const course of orderLinkedCourses(input.linkedCourses)) {
    if (course.status !== "PUBLISHED") {
      skipped.push({ courseId: course.id, reason: "NOT_PUBLISHED" });
      continue;
    }
    if (input.heldCourseIds.includes(course.id)) {
      skipped.push({ courseId: course.id, reason: "ALREADY_HAS" });
      continue;
    }
    return { assignCourseIds: [course.id], skipped, noCourse: false };
  }

  const match = pickLibraryMatch(input.kpiName, input.kpiDescription, input.libraryCourses, input.heldCourseIds);
  if (match) {
    return { assignCourseIds: [match.id], skipped, noCourse: false };
  }
  return { assignCourseIds: [], skipped: [...skipped, { courseId: null, reason: "NO_COURSE" }], noCourse: true };
}

export function overloaded(activeCount: number, warnAt: number): boolean {
  return activeCount > warnAt;
}

export const RECHECK_REMOVE_REASON = "KPI target met after score correction";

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
