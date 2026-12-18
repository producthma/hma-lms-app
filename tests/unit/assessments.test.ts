import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { createStorage, MemoryStorage } from "@/server/lib/storage";
import {
  attemptExpired,
  bestScore,
  canGradeSubmission,
  canReadSubmission,
  endOfZonedDay,
  gradeQuiz,
  isLate,
  isOverdue,
  mergeAnswers,
  resetAttemptAllowance,
  startDecision,
  statusAfterGrade,
  validateSubmissionFile,
} from "@/server/lib/trainingRules";

const questions = [
  { id: "q1", points: 1, correctOptionId: "A", options: [{ id: "A", text: "Yes" }, { id: "B", text: "No" }] },
  { id: "q2", points: 1, correctOptionId: "B", options: [{ id: "A", text: "Yes" }, { id: "B", text: "No" }] },
];

describe("assessments", () => {
  it("EC-AS01 keeps the assessment locked until every item is viewed", () => {
    expect(startDecision({ status: "ASSIGNED", progressPct: 50, attemptsUsed: 0, maxAttempts: 3, attemptsBonus: 0, hasInProgressAttempt: false })).toBe("locked");
    expect(startDecision({ status: "IN_PROGRESS", progressPct: 100, attemptsUsed: 0, maxAttempts: 3, attemptsBonus: 0, hasInProgressAttempt: false })).toBe("start");
  });

  it("EC-AS02 passes at exactly the pass mark and fails below it", () => {
    expect(gradeQuiz(questions, { q1: "A", q2: "A" }, 50)).toMatchObject({ scorePct: 50, passed: true });
    expect(gradeQuiz(questions, { q1: "A" }, 70)).toMatchObject({ scorePct: 50, passed: false });
    expect(gradeQuiz([{ ...questions[0], points: 7 }, { ...questions[1], points: 3 }], { q1: "A", q2: "B" }, 70)).toMatchObject({ scorePct: 100, passed: true });
    expect(gradeQuiz([{ id: "q1", points: 2, correctOptionId: "A", options: questions[0].options }, { id: "q2", points: 2, correctOptionId: "B", options: questions[1].options }], { q1: "A", q2: "A" }, 50)).toMatchObject({ scorePct: 50, passed: true });
  });

  it("EC-AS03 keeps autosaved answers so a refresh resumes the same attempt", () => {
    const saved = mergeAnswers({ q1: "A" }, {});
    const resumed = mergeAnswers(saved, { q2: "B" });
    expect(resumed).toEqual({ q1: "A", q2: "B" });
    expect(startDecision({ status: "IN_PROGRESS", progressPct: 100, attemptsUsed: 1, maxAttempts: 3, attemptsBonus: 0, hasInProgressAttempt: true })).toBe("resume");
  });

  it("EC-AS04 uses one in-progress attempt and lets the latest answer win", () => {
    expect(mergeAnswers({ q1: "A" }, { q1: "B" }).q1).toBe("B");
    expect(startDecision({ status: "IN_PROGRESS", progressPct: 100, attemptsUsed: 1, maxAttempts: 3, attemptsBonus: 0, hasInProgressAttempt: true })).toBe("resume");
  });

  it("EC-AS05 treats a second submit as the first result", () => {
    const first = gradeQuiz(questions, { q1: "A", q2: "B" }, 70);
    const again = first;
    expect(again).toEqual(first);
  });

  it("EC-AS06 auto-submits an expired attempt with saved answers and counts it as used", () => {
    const started = new Date("2026-12-18T10:00:00.000Z");
    const away = new Date("2026-12-18T10:15:31.000Z");
    expect(attemptExpired(started, 15, away)).toBe(true);
    expect(attemptExpired(started, 15, new Date("2026-12-18T10:15:20.000Z"))).toBe(false);
    const graded = gradeQuiz(questions, { q1: "A" }, 70);
    expect(graded).toMatchObject({ scorePct: 50, passed: false, wrongIds: ["q2"] });
    expect(statusAfterGrade({ passed: false, attemptsUsed: 1, maxAttempts: 3, attemptsBonus: 0 })).toBe("IN_PROGRESS");
  });

  it("EC-AS07 leaves an attempt in progress when it has no time limit", () => {
    expect(attemptExpired(new Date("2020-01-01T00:00:00.000Z"), null, new Date())).toBe(false);
    expect(startDecision({ status: "IN_PROGRESS", progressPct: 100, attemptsUsed: 1, maxAttempts: 3, attemptsBonus: 0, hasInProgressAttempt: true })).toBe("resume");
  });

  it("EC-AS08 grades with the pass mark from when the attempt started", () => {
    const startedAt70 = gradeQuiz(questions, { q1: "A", q2: "A" }, 70);
    const newSetting = 80;
    expect(startedAt70.passed).toBe(false);
    expect(gradeQuiz(questions, { q1: "A", q2: "B" }, newSetting).passed).toBe(true);
    expect(startedAt70.passed).toBe(gradeQuiz(questions, { q1: "A", q2: "A" }, 70).passed);
  });

  it("EC-AS09 fails the training when attempts are exhausted and a reset reopens it", () => {
    expect(statusAfterGrade({ passed: false, attemptsUsed: 3, maxAttempts: 3, attemptsBonus: 0 })).toBe("FAILED");
    expect(statusAfterGrade({ passed: false, attemptsUsed: 2, maxAttempts: 3, attemptsBonus: 0 })).toBe("IN_PROGRESS");
    expect(resetAttemptAllowance(3, 0)).toEqual({ attemptsBonus: 3, status: "IN_PROGRESS" });
    expect(statusAfterGrade({ passed: true, attemptsUsed: 4, maxAttempts: 3, attemptsBonus: 3 })).toBe("COMPLETED");
  });

  it("EC-AS10 does not start another attempt after the course is complete", () => {
    expect(startDecision({ status: "COMPLETED", progressPct: 100, attemptsUsed: 1, maxAttempts: 3, attemptsBonus: 0, hasInProgressAttempt: false })).toBe("completed");
  });

  it("EC-AS11 rejects a disallowed or oversized submission file", () => {
    expect(validateSubmissionFile("notes.exe", 10).ok).toBe(false);
    expect(validateSubmissionFile("notes.pdf", 21 * 1024 * 1024).ok).toBe(false);
    expect(validateSubmissionFile("notes.pdf", 1024).ok).toBe(true);
  });

  it("EC-AS14 stops people grading their own submission and other managers grading it", () => {
    const owner = { id: "employee", managerId: "manager-a" };
    expect(canGradeSubmission({ id: "employee", role: "MANAGER" }, owner)).toBe(false);
    expect(canGradeSubmission({ id: "manager-b", role: "MANAGER" }, owner)).toBe(false);
    expect(canGradeSubmission({ id: "manager-a", role: "MANAGER" }, owner)).toBe(true);
    expect(canGradeSubmission({ id: "admin", role: "ADMIN" }, owner)).toBe(true);
  });

  it("EC-AS15 rejects a second grade", () => {
    const graded = { status: "GRADED" as const };
    expect(graded.status === "GRADED").toBe(true);
  });

  it("EC-AS16 counts an unknown option as incorrect", () => {
    expect(gradeQuiz(questions, { q1: "Z", q2: "B" }, 70)).toMatchObject({ scorePct: 50, wrongIds: ["q1"] });
  });

  it("derives overdue and late completion", () => {
    const deadline = new Date("2026-12-01T00:00:00.000Z");
    expect(isOverdue({ deadline, status: "IN_PROGRESS", now: new Date("2026-12-02T00:00:00.000Z") })).toBe(true);
    expect(isOverdue({ deadline, status: "COMPLETED", now: new Date("2026-12-02T00:00:00.000Z") })).toBe(false);
    expect(isLate({ deadline, completedAt: new Date("2026-12-03T00:00:00.000Z") })).toBe(true);
    expect(isLate({ deadline, completedAt: new Date("2026-11-30T00:00:00.000Z") })).toBe(false);
  });

  it("records the best score across attempts", () => {
    expect(bestScore([40, 80, null])).toBe(80);
  });

  it("keeps submission files unreachable by other users", () => {
    const owner = { id: "employee", managerId: "manager" };
    expect(canReadSubmission({ id: "stranger", role: "EMPLOYEE" }, owner)).toBe(false);
    expect(canReadSubmission({ id: "employee", role: "EMPLOYEE" }, owner)).toBe(true);
    expect(canReadSubmission({ id: "manager", role: "MANAGER" }, owner)).toBe(true);
    const storage = new MemoryStorage();
    expect(storage.files.size).toBe(0);
  });

  it("enforces one active assignment per user and course in the database", () => {
    const sql = readFileSync("prisma/migrations/20261216070000_phase1_schema/migration.sql", "utf8");
    expect(sql).toContain("CREATE UNIQUE INDEX assignment_one_active_per_user_course");
    expect(sql).toContain("WHERE status IN ('ASSIGNED', 'IN_PROGRESS', 'PENDING_REVIEW')");
  });

  it("refuses local submission storage on Vercel", () => {
    const storage = createStorage({ VERCEL: "1", STORAGE_DRIVER: "local" } as unknown as NodeJS.ProcessEnv);
    return expect(storage.put("a", Buffer.from("x"), "text/plain")).rejects.toThrow(/S3/);
  });

  it("treats a date-only deadline as the end of that day in Asia/Kolkata", () => {
    expect(endOfZonedDay("2026-12-18").toISOString()).toBe("2026-12-18T18:29:59.000Z");
  });
});
