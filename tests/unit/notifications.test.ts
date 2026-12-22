import { describe, expect, it } from "vitest";

import {
  calendarDaysUntil,
  isNewlyOverdue,
  issueFingerprint,
  reminderDedupeKey,
  reminderKind,
  shouldEmail,
} from "@/server/lib/notificationRules";

describe("notifications", () => {
  it("emails critical notices even when the preference is off", () => {
    expect(shouldEmail({ type: "ASSIGNMENT_CREATED", emailNotifications: false, mandatory: true })).toBe(true);
    expect(shouldEmail({ type: "ASSIGNMENT_OVERDUE", emailNotifications: false })).toBe(true);
    expect(shouldEmail({ type: "SUBMISSION_PENDING_REVIEW", emailNotifications: false })).toBe(true);
    expect(shouldEmail({ type: "TRAINING_FAILED", emailNotifications: false })).toBe(true);
    expect(shouldEmail({ type: "WELCOME", emailNotifications: false })).toBe(true);
  });

  it("lets the preference turn off non-critical emails", () => {
    expect(shouldEmail({ type: "KPI_SCORE_RECORDED", emailNotifications: false })).toBe(false);
    expect(shouldEmail({ type: "ASSIGNMENT_UPDATED", emailNotifications: false })).toBe(false);
    expect(shouldEmail({ type: "DEADLINE_REMINDER_7D", emailNotifications: false })).toBe(false);
    expect(shouldEmail({ type: "ASSESSMENT_RESULT", emailNotifications: false })).toBe(false);
    expect(shouldEmail({ type: "KPI_SCORE_RECORDED", emailNotifications: true })).toBe(true);
    expect(shouldEmail({ type: "ASSIGNMENT_CREATED", emailNotifications: false, mandatory: false })).toBe(false);
  });

  it("keeps a removed assignment in the app only", () => {
    expect(shouldEmail({ type: "ASSIGNMENT_REMOVED", emailNotifications: true })).toBe(false);
  });

  it("reminds at 7 days and 1 day and skips a submission waiting for review", () => {
    const now = new Date("2026-12-18T06:00:00.000Z");
    expect(reminderKind({ deadline: new Date("2026-12-25T12:00:00.000Z"), status: "ASSIGNED", now })).toBe("DEADLINE_REMINDER_7D");
    expect(reminderKind({ deadline: new Date("2026-12-19T12:00:00.000Z"), status: "IN_PROGRESS", now })).toBe("DEADLINE_REMINDER_1D");
    expect(reminderKind({ deadline: new Date("2026-12-19T12:00:00.000Z"), status: "PENDING_REVIEW", now })).toBeNull();
    expect(calendarDaysUntil(new Date("2026-12-25T12:00:00.000Z"), now)).toBe(7);
  });

  it("marks an assignment overdue only while it is still open", () => {
    const now = new Date("2026-12-18T06:00:00.000Z");
    expect(isNewlyOverdue({ deadline: new Date("2026-12-17T06:00:00.000Z"), status: "IN_PROGRESS", now })).toBe(true);
    expect(isNewlyOverdue({ deadline: new Date("2026-12-17T06:00:00.000Z"), status: "COMPLETED", now })).toBe(false);
  });

  it("re-triggers a reminder when the deadline changes", () => {
    const first = reminderDedupeKey("DEADLINE_REMINDER_7D", "a1", new Date("2026-12-25T18:29:59.000Z"));
    const again = reminderDedupeKey("DEADLINE_REMINDER_7D", "a1", new Date("2026-12-25T18:29:59.000Z"));
    const changed = reminderDedupeKey("DEADLINE_REMINDER_7D", "a1", new Date("2026-12-28T18:29:59.000Z"));
    expect(again).toBe(first);
    expect(changed).not.toBe(first);
  });

  it("treats the same sync issues as not new", () => {
    const issues = [{ code: "INVALID_VALUE", tab: "Users", rowKey: "a@example.com", message: "Bad row" }];
    expect(issueFingerprint(issues)).toBe(issueFingerprint([...issues]));
    expect(issueFingerprint(issues)).not.toBe(issueFingerprint([]));
  });
});
