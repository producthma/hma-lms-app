import { describe, expect, it } from "vitest";

import {
  averageBestScore,
  completionRate,
  isActiveLearner,
  needsTraining,
  onTimeRate,
  passRate,
  statusShare,
} from "@/server/lib/dashboardRules";

const from = new Date("2026-09-01T00:00:00.000Z");
const to = new Date("2026-12-18T00:00:00.000Z");

const rows = [
  { status: "COMPLETED", createdAt: new Date("2026-10-01T00:00:00.000Z"), completedAt: new Date("2026-10-10T00:00:00.000Z"), deadline: new Date("2026-10-12T00:00:00.000Z"), bestScorePct: 80 },
  { status: "COMPLETED", createdAt: new Date("2026-10-02T00:00:00.000Z"), completedAt: new Date("2026-10-20T00:00:00.000Z"), deadline: new Date("2026-10-15T00:00:00.000Z"), bestScorePct: 60 },
  { status: "FAILED", createdAt: new Date("2026-10-03T00:00:00.000Z"), completedAt: null, deadline: null, bestScorePct: 40 },
  { status: "IN_PROGRESS", createdAt: new Date("2026-10-04T00:00:00.000Z"), completedAt: null, deadline: null, bestScorePct: null },
  { status: "REMOVED", createdAt: new Date("2026-10-05T00:00:00.000Z"), completedAt: null, deadline: null, bestScorePct: null },
];

describe("dashboard metrics", () => {
  it("matches the hand-computed completion rate", () => {
    expect(completionRate(rows, from, to)).toBe(50);
  });

  it("matches the hand-computed on-time rate", () => {
    expect(onTimeRate(rows)).toBe(50);
  });

  it("matches the hand-computed average score and pass rate", () => {
    expect(averageBestScore(rows, from, to)).toBe(70);
    expect(passRate([
      { status: "GRADED", passed: true },
      { status: "GRADED", passed: true },
      { status: "GRADED", passed: false },
      { status: "GRADED", passed: true },
      { status: "IN_PROGRESS", passed: null },
    ])).toBe(75);
  });

  it("matches the hand-computed KPI health shares", () => {
    expect(statusShare(["ON_TRACK", "ON_TRACK", "AT_RISK", "CRITICAL"])).toEqual({
      onTrack: 50,
      atRisk: 25,
      critical: 25,
      total: 4,
    });
  });

  it("counts an active learner and ignores an inactive user", () => {
    const now = new Date("2026-12-18T00:00:00.000Z");
    expect(isActiveLearner({ status: "ACTIVE", assignments: [{ startedAt: new Date("2026-12-01T00:00:00.000Z"), completedAt: null }], now })).toBe(true);
    expect(isActiveLearner({ status: "INACTIVE", assignments: [{ startedAt: new Date("2026-12-01T00:00:00.000Z"), completedAt: null }], now })).toBe(false);
  });

  it("flags a critical KPI with mapped courses and no training since that cycle", () => {
    expect(needsTraining({ latestStatus: "CRITICAL", mappedCourseCount: 2, hasAssignmentSinceCycle: false })).toBe(true);
    expect(needsTraining({ latestStatus: "CRITICAL", mappedCourseCount: 2, hasAssignmentSinceCycle: true })).toBe(false);
  });
});
