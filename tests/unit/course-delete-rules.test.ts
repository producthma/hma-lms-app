import { describe, expect, it } from "vitest";

import {
  autoAssignNoticeKeys,
  courseDeleteBlockMessage,
  isUntouchedAssignment,
  notificationPointsAtAssignment,
  summarizeCourseDelete,
  type CourseDeleteAssignment,
} from "@/server/lib/courseDeleteRules";
import { canDeleteCourses, assertCanDeleteCourses } from "@/server/policies/access";
import { AppError } from "@/server/lib/errors";

const now = new Date("2026-12-31T00:00:00.000Z");

function assignment(overrides: Partial<CourseDeleteAssignment> = {}): CourseDeleteAssignment {
  return {
    id: "asg-1",
    userId: "user-1",
    status: "ASSIGNED",
    startedAt: null,
    completedAt: null,
    attemptsUsed: 0,
    deadline: null,
    progressCount: 0,
    attemptCount: 0,
    submissionCount: 0,
    reviewCount: 0,
    hasImpact: false,
    ...overrides,
  };
}

describe("course delete rules", () => {
  it("treats an assigned course with no progress as untouched", () => {
    expect(isUntouchedAssignment(assignment())).toBe(true);
    expect(
      isUntouchedAssignment(
        assignment({ deadline: new Date("2026-12-01T00:00:00.000Z") }),
      ),
    ).toBe(true);
  });

  it("refuses delete when any assignment is started, completed, failed, or reviewed", () => {
    const preview = summarizeCourseDelete({
      contentItems: 2,
      questions: 3,
      kpiLinks: 1,
      assignments: [
        assignment(),
        assignment({ id: "asg-2", userId: "user-2", status: "IN_PROGRESS", startedAt: now, progressCount: 1 }),
        assignment({ id: "asg-3", userId: "user-3", status: "COMPLETED", completedAt: now, attemptCount: 1, attemptsUsed: 1 }),
        assignment({
          id: "asg-4",
          userId: "user-4",
          status: "FAILED",
          attemptCount: 3,
          attemptsUsed: 3,
        }),
        assignment({
          id: "asg-5",
          userId: "user-5",
          status: "PENDING_REVIEW",
          attemptCount: 1,
          submissionCount: 1,
        }),
        assignment({
          id: "asg-6",
          userId: "user-6",
          status: "IN_PROGRESS",
          startedAt: now,
          progressCount: 1,
          deadline: new Date("2026-12-01T00:00:00.000Z"),
        }),
        assignment({
          id: "asg-7",
          userId: "user-7",
          status: "COMPLETED",
          reviewCount: 1,
          submissionCount: 1,
          attemptCount: 1,
        }),
      ],
      now,
    });
    expect(preview.deletable).toBe(false);
    expect(preview.counts.blockingAssignments).toBe(6);
    expect(preview.counts.inProgress).toBe(2);
    expect(preview.counts.completed).toBe(2);
    expect(preview.counts.failed).toBe(1);
    expect(preview.counts.pendingReview).toBe(1);
    expect(preview.counts.overdueWithProgress).toBe(1);
    expect(preview.counts.withAttempts).toBe(4);
    expect(preview.counts.withSubmissions).toBe(2);
    expect(preview.counts.withReviews).toBe(1);
    expect(preview.reason).toContain("Archive the course instead.");
    expect(preview.reason).toContain("6 assignments have already been started");
  });

  it("allows delete when every assignment is untouched", () => {
    const preview = summarizeCourseDelete({
      contentItems: 1,
      questions: 1,
      kpiLinks: 1,
      assignments: [assignment(), assignment({ id: "asg-2", userId: "user-1" })],
      now,
    });
    expect(preview.deletable).toBe(true);
    expect(preview.counts.untouchedAssignments).toBe(2);
    expect(preview.counts.people).toBe(1);
  });

  it("refuses removed or cancelled assignment history", () => {
    const preview = summarizeCourseDelete({
      contentItems: 0,
      questions: 0,
      kpiLinks: 0,
      assignments: [assignment({ status: "REMOVED" })],
      now,
    });
    expect(preview.deletable).toBe(false);
    expect(preview.counts.historyAssignments).toBe(1);
    expect(courseDeleteBlockMessage(preview.counts)).toContain("removed or cancelled");
  });

  it("matches notifications that point at an assignment", () => {
    expect(notificationPointsAtAssignment({ link: "/training/asg-1", dedupeKey: null }, "asg-1")).toBe(true);
    expect(notificationPointsAtAssignment({ link: "/training", dedupeKey: "OVERDUE:asg-1" }, "asg-1")).toBe(true);
    expect(notificationPointsAtAssignment({ link: "/training", dedupeKey: "ASSIGNMENT_CREATED:score-1" }, "asg-1")).toBe(
      false,
    );
    expect(autoAssignNoticeKeys("score-1")).toEqual([
      "ASSIGNMENT_CREATED:score-1",
      "ASSIGNMENT_CREATED_MANAGER:score-1",
    ]);
  });

  it("lets only an admin delete a course", () => {
    const admin = { id: "a1", role: "ADMIN" as const, departmentId: null };
    const manager = { id: "m1", role: "MANAGER" as const, departmentId: "sales" };
    const employee = { id: "e1", role: "EMPLOYEE" as const, departmentId: "sales" };
    expect(canDeleteCourses(admin)).toBe(true);
    expect(canDeleteCourses(manager)).toBe(false);
    expect(canDeleteCourses(employee)).toBe(false);
    expect(() => assertCanDeleteCourses(manager)).toThrow(AppError);
    expect(() => assertCanDeleteCourses(employee)).toThrow(/admin/);
    expect(() => assertCanDeleteCourses(admin)).not.toThrow();
  });
});
