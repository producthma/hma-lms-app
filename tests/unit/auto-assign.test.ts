import { describe, expect, it } from "vitest";

import { overloaded, planAutoAssign, type ScoreSnap } from "@/server/lib/autoAssignRules";
import { keywordScore, pickLibraryMatch } from "@/server/lib/courseMatch";
import { aggregateImpact, fillImpactSlots, impactDelta, overlapNote } from "@/server/lib/impactRules";
import { missedPersonalTarget, metPersonalTarget } from "@/server/lib/personKpiRules";
import { endOfZonedDay } from "@/server/lib/trainingRules";

const now = new Date("2026-12-18T06:00:00.000Z");

function score(cycleKey: string, status: ScoreSnap["status"] = "CRITICAL", achievementPct = 60): ScoreSnap {
  return { id: cycleKey, cycleKey, achievementPct, thresholdAtTime: 80, status };
}

function plan(overrides: Partial<Parameters<typeof planAutoAssign>[0]> = {}) {
  return planAutoAssign({
    kpiStatus: "ACTIVE",
    userStatus: "ACTIVE",
    assigned: true,
    frequency: "MONTHLY",
    score: score("2026-11"),
    linkedCourses: [
      { id: "c2", status: "PUBLISHED", courseCode: "CS-102", title: "Discovery" },
      { id: "c1", status: "PUBLISHED", courseCode: "CS-101", title: "Objections" },
    ],
    libraryCourses: [],
    heldCourseIds: [],
    alreadyAutoForScore: false,
    kpiName: "Calls",
    kpiDescription: "Outbound calls",
    now,
    applyStaleness: true,
    ...overrides,
  });
}

describe("auto-assignment", () => {
  it("assigns one linked course in courseCode then title order", () => {
    expect(plan().assignCourseIds).toEqual(["c1"]);
  });

  it("skips a draft or archived mapped course", () => {
    const result = plan({
      linkedCourses: [
        { id: "draft", status: "DRAFT", courseCode: "CS-100", title: "Draft" },
        { id: "live", status: "PUBLISHED", courseCode: "CS-101", title: "Live" },
      ],
    });
    expect(result.assignCourseIds).toEqual(["live"]);
  });

  it("skips a course the person already has, including a completed one", () => {
    const result = plan({ heldCourseIds: ["c1"] });
    expect(result.assignCourseIds).toEqual(["c2"]);
  });

  it("matches the library when every linked course is already held", () => {
    const result = plan({
      heldCourseIds: ["c1", "c2"],
      libraryCourses: [
        {
          id: "lib",
          courseCode: "CS-200",
          title: "Outbound calls clinic",
          description: null,
          category: "Sales",
          skillTags: ["calls"],
          status: "PUBLISHED",
        },
      ],
    });
    expect(result.assignCourseIds).toEqual(["lib"]);
  });

  it("assigns nothing and flags no course when the library score is 0", () => {
    const result = plan({
      linkedCourses: [],
      libraryCourses: [
        {
          id: "other",
          courseCode: "CS-300",
          title: "Unrelated",
          description: null,
          category: "Finance",
          skillTags: ["tax"],
          status: "PUBLISHED",
        },
      ],
    });
    expect(result.assignCourseIds).toEqual([]);
    expect(result.noCourse).toBe(true);
  });

  it("does not assign a second course for the same KPI month", () => {
    expect(plan({ alreadyAutoForScore: true }).skipped[0]?.reason).toBe("ALREADY_ASSIGNED_FOR_KPI_MONTH");
  });

  it("does not assign when achievement meets the personal target", () => {
    const result = plan({ score: score("2026-11", "ON_TRACK", 100) });
    expect(result.assignCourseIds).toEqual([]);
    expect(result.skipped[0]?.reason).toBe("NOT_MISSED");
  });

  it("treats an at-risk score below 100 as a miss", () => {
    expect(plan({ score: score("2026-11", "AT_RISK", 90) }).assignCourseIds).toEqual(["c1"]);
  });

  it("does not assign from a stale historical cycle on confirm", () => {
    const result = plan({ score: score("2026-08") });
    expect(result.skipped[0]?.reason).toBe("STALE_CYCLE");
  });

  it("re-checks a stale edited cycle when staleness is off", () => {
    expect(plan({ score: score("2026-08"), applyStaleness: false }).assignCourseIds).toEqual(["c1"]);
  });

  it("does not use consecutiveCycles: one miss is enough", () => {
    expect(plan({ score: score("2026-11") }).assignCourseIds).toHaveLength(1);
  });

  it("does not trigger without a personal assignment, for an inactive employee, or for an archived KPI", () => {
    expect(plan({ assigned: false }).skipped[0]?.reason).toBe("NOT_ASSIGNED");
    expect(plan({ userStatus: "INACTIVE" }).skipped[0]?.reason).toBe("INACTIVE");
    expect(plan({ kpiStatus: "ARCHIVED" }).skipped[0]?.reason).toBe("ARCHIVED_KPI");
  });

  it("warns when active trainings are above the overload setting", () => {
    expect(overloaded(6, 5)).toBe(true);
    expect(overloaded(5, 5)).toBe(false);
  });

  it("sets the deadline to the end of that day in Asia/Kolkata", () => {
    expect(endOfZonedDay("2027-01-17").toISOString()).toBe("2027-01-17T18:29:59.000Z");
  });
});

describe("personal target miss rule", () => {
  it("marks achievement of 100 or more as met in both directions", () => {
    expect(metPersonalTarget(100)).toBe(true);
    expect(missedPersonalTarget(99.99)).toBe(true);
    expect(missedPersonalTarget(100)).toBe(false);
  });
});

describe("library match", () => {
  it("scores keyword overlap and breaks ties by courseCode", () => {
    expect(
      keywordScore("outbound calls", {
        id: "a",
        courseCode: "B",
        title: "Calls clinic",
        description: null,
        category: "Sales",
        skillTags: [],
        status: "PUBLISHED",
      }),
    ).toBe(1);
    const picked = pickLibraryMatch(
      "Calls",
      null,
      [
        { id: "b", courseCode: "CS-2", title: "Calls two", description: null, category: "Sales", skillTags: [], status: "PUBLISHED" },
        { id: "a", courseCode: "CS-1", title: "Calls one", description: null, category: "Sales", skillTags: [], status: "PUBLISHED" },
      ],
      [],
    );
    expect(picked?.id).toBe("a");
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
