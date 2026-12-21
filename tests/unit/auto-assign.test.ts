import { describe, expect, it } from "vitest";

import { overloaded, planAutoAssign, type ScoreSnap } from "@/server/lib/autoAssignRules";
import { aggregateImpact, fillImpactSlots, impactDelta, overlapNote } from "@/server/lib/impactRules";
import { endOfZonedDay } from "@/server/lib/trainingRules";

const now = new Date("2026-12-18T06:00:00.000Z");

function score(cycleKey: string, status: ScoreSnap["status"] = "CRITICAL", achievementPct = 60): ScoreSnap {
  return { id: cycleKey, cycleKey, achievementPct, thresholdAtTime: 80, status };
}

function plan(overrides: Partial<Parameters<typeof planAutoAssign>[0]> = {}) {
  return planAutoAssign({
    kpiStatus: "ACTIVE",
    userStatus: "ACTIVE",
    excluded: false,
    frequency: "MONTHLY",
    consecutiveCycles: 1,
    latest: score("2026-11"),
    recent: [score("2026-11")],
    courses: [
      { id: "c1", status: "PUBLISHED" },
      { id: "c2", status: "PUBLISHED" },
      { id: "c3", status: "PUBLISHED" },
    ],
    activeCourseIds: [],
    assignedForScoreCourseIds: [],
    now,
    ...overrides,
  });
}

describe("auto-assignment", () => {
  it("EC-A01 assigns every published mapped course with no cap", () => {
    const courses = Array.from({ length: 8 }, (_, index) => ({ id: `c${index}`, status: "PUBLISHED" as const }));
    expect(plan({ courses }).assignCourseIds).toHaveLength(8);
    expect(plan().assignCourseIds).toEqual(["c1", "c2", "c3"]);
  });

  it("EC-A02 skips a draft or archived mapped course", () => {
    const result = plan({
      courses: [
        { id: "draft", status: "DRAFT" },
        { id: "old", status: "ARCHIVED" },
        { id: "live", status: "PUBLISHED" },
      ],
    });
    expect(result.assignCourseIds).toEqual(["live"]);
    expect(result.skipped.map((item) => item.reason)).toEqual(["NOT_PUBLISHED", "NOT_PUBLISHED"]);
  });

  it("EC-A03 skips a course that is already active", () => {
    const result = plan({ activeCourseIds: ["c2"] });
    expect(result.assignCourseIds).toEqual(["c1", "c3"]);
    expect(result.skipped).toContainEqual({ courseId: "c2", reason: "ALREADY_ACTIVE" });
  });

  it("EC-A04 assigns a course once when two critical KPIs map to it", () => {
    const second = plan({ activeCourseIds: ["c1", "c2", "c3"] });
    expect(second.assignCourseIds).toEqual([]);
    expect(second.skipped.every((item) => item.reason === "ALREADY_ACTIVE")).toBe(true);
  });

  it("EC-A05 creates nothing new when the same score is synced again", () => {
    const result = plan({ assignedForScoreCourseIds: ["c1", "c2", "c3"], activeCourseIds: ["c1", "c2", "c3"] });
    expect(result.assignCourseIds).toEqual([]);
  });

  it("EC-A06 does not recreate an assignment the manager removed for the same score", () => {
    const result = plan({ assignedForScoreCourseIds: ["c1"], activeCourseIds: [] });
    expect(result.assignCourseIds).toEqual(["c2", "c3"]);
    expect(result.skipped).toContainEqual({ courseId: "c1", reason: "ALREADY_ASSIGNED_FOR_SCORE" });
  });

  it("EC-A07 leaves existing training alone when the score is corrected to on track", () => {
    const result = plan({ latest: score("2026-11", "ON_TRACK", 110), recent: [score("2026-11", "ON_TRACK", 110)] });
    expect(result.assignCourseIds).toEqual([]);
    expect(result.skipped[0]?.reason).toBe("NOT_CRITICAL");
  });

  it("EC-A08 does not assign from a stale historical cycle", () => {
    const result = plan({ latest: score("2026-08"), recent: [score("2026-08")] });
    expect(result.assignCourseIds).toEqual([]);
    expect(result.skipped[0]?.reason).toBe("STALE_CYCLE");
  });

  it("EC-A09 recognises a streak after a late earlier result arrives", () => {
    const result = plan({
      consecutiveCycles: 2,
      latest: score("2026-11"),
      recent: [score("2026-11"), score("2026-10")],
    });
    expect(result.assignCourseIds).toHaveLength(3);
  });

  it("EC-A10 breaks the streak when a cycle in between has no result", () => {
    const result = plan({
      consecutiveCycles: 2,
      latest: score("2026-11"),
      recent: [score("2026-11"), score("2026-09")],
    });
    expect(result.assignCourseIds).toEqual([]);
    expect(result.skipped[0]?.reason).toBe("NO_STREAK");
  });

  it("requires two consecutive critical cycles when N is 2", () => {
    const first = plan({ consecutiveCycles: 2, recent: [score("2026-11")] });
    expect(first.skipped[0]?.reason).toBe("NO_STREAK");
    const second = plan({ consecutiveCycles: 2, recent: [score("2026-11"), score("2026-10")] });
    expect(second.assignCourseIds).toHaveLength(3);
  });

  it("does not trigger for an excluded or inactive employee or an archived KPI", () => {
    expect(plan({ excluded: true }).skipped[0]?.reason).toBe("EXCLUDED");
    expect(plan({ userStatus: "INACTIVE" }).skipped[0]?.reason).toBe("INACTIVE");
    expect(plan({ kpiStatus: "ARCHIVED" }).skipped[0]?.reason).toBe("ARCHIVED_KPI");
  });

  it("EC-A11 assigns again after an earlier completion when nothing is active", () => {
    expect(plan({ activeCourseIds: [], assignedForScoreCourseIds: [] }).assignCourseIds).toHaveLength(3);
  });

  it("EC-A12 warns when active trainings are above the overload setting", () => {
    expect(overloaded(6, 5)).toBe(true);
    expect(overloaded(5, 5)).toBe(false);
  });

  it("EC-A13 does not remove existing assignments when links change", () => {
    const result = plan({ courses: [{ id: "c9", status: "PUBLISHED" }], activeCourseIds: ["c1"] });
    expect(result.assignCourseIds).toEqual(["c9"]);
  });

  it("EC-A14 sets the deadline to the end of that day in Asia/Kolkata", () => {
    expect(endOfZonedDay("2027-01-17").toISOString()).toBe("2027-01-17T18:29:59.000Z");
  });

  it("EC-A15 treats a unique conflict as a skipped duplicate rather than a second assignment", () => {
    const result = plan({ activeCourseIds: ["c1"] });
    expect(result.assignCourseIds).not.toContain("c1");
  });
});

describe("impact", () => {
  const completedAt = new Date("2026-11-15T00:00:00.000Z");
  const november = {
    id: "nov",
    cycleStart: new Date("2026-10-31T18:30:00.000Z"),
    cycleEnd: new Date("2026-11-30T18:30:00.000Z"),
    achievementPct: 60,
  };
  const december = {
    id: "dec",
    cycleStart: new Date("2026-11-30T18:30:00.000Z"),
    cycleEnd: new Date("2026-12-31T18:30:00.000Z"),
    achievementPct: 90,
  };
  const january = {
    id: "jan",
    cycleStart: new Date("2026-12-31T18:30:00.000Z"),
    cycleEnd: new Date("2027-01-31T18:30:00.000Z"),
    achievementPct: 100,
  };

  it("EC-I01 waits when no later result exists", () => {
    expect(fillImpactSlots(completedAt, [november]).after1ScoreId).toBeNull();
  });

  it("EC-I02 ignores a result from the same cycle as completion", () => {
    expect(fillImpactSlots(completedAt, [november, december]).after1ScoreId).toBe("dec");
  });

  it("EC-I03 fills the slot from the next available later result", () => {
    expect(fillImpactSlots(completedAt, [november, january]).after1ScoreId).toBe("jan");
  });

  it("EC-I04 recomputes the delta when a later value is corrected", () => {
    expect(impactDelta(60, 90)).toBe(30);
    expect(impactDelta(60, 75)).toBe(15);
  });

  it("EC-I05 notes that overlapping courses share the KPI movement", () => {
    expect(overlapNote(3)).toBe("movement shared with 2 other courses");
    expect(overlapNote(1)).toBeNull();
  });

  it("EC-I06 reports the sample size", () => {
    expect(aggregateImpact([30, null, 10])).toEqual({ average: 20, n: 2, label: "n = 2" });
  });

  it("EC-I07 compares achievement percentages rather than raw values", () => {
    expect(impactDelta(50, 80)).toBe(30);
  });

  it("fills after1 and after2 from the next two later cycles", () => {
    const slots = fillImpactSlots(completedAt, [november, december, january]);
    expect(slots.after1AchievementPct).toBe(90);
    expect(slots.after2AchievementPct).toBe(100);
    expect(impactDelta(60, slots.after1AchievementPct)).toBe(30);
    expect(impactDelta(60, slots.after2AchievementPct)).toBe(40);
  });
});
