import { describe, expect, it } from "vitest";

import {
  assertCanEditCourses,
  assertContentUrl,
  assertQuestionOptions,
  publishBlockers,
  questionUsedByAttempt,
} from "@/server/lib/courseWriteRules";
import { assertCanDeleteCourses } from "@/server/policies/access";

const admin = { id: "a1", role: "ADMIN" as const, departmentId: null };
const manager = { id: "m1", role: "MANAGER" as const, departmentId: "sales" };
const employee = { id: "e1", role: "EMPLOYEE" as const, departmentId: "sales" };

describe("course write rules", () => {
  it("lets an admin or manager edit courses", () => {
    expect(() => assertCanEditCourses(admin)).not.toThrow();
    expect(() => assertCanEditCourses(manager)).not.toThrow();
    expect(() => assertCanEditCourses(employee)).toThrow(/admin or manager/);
    expect(() => assertCanDeleteCourses(manager)).toThrow(/admin/);
    expect(() => assertCanDeleteCourses(admin)).not.toThrow();
  });

  it("keeps content as http links", () => {
    expect(assertContentUrl("https://example.com/guide")).toBe("https://example.com/guide");
    expect(() => assertContentUrl("ftp://example.com/guide")).toThrow(/link/);
    expect(() => assertContentUrl("not-a-link")).toThrow(/link/);
  });

  it("requires two options and a correct option", () => {
    expect(
      assertQuestionOptions(
        [
          { id: "a", text: "Yes" },
          { id: "b", text: "No" },
        ],
        "a",
      ).correctOptionId,
    ).toBe("a");
    expect(() => assertQuestionOptions([{ id: "a", text: "Yes" }], "a")).toThrow(/two options/);
    expect(() =>
      assertQuestionOptions(
        [
          { id: "a", text: "Yes" },
          { id: "b", text: "No" },
        ],
        "c",
      ),
    ).toThrow(/correct option/);
  });

  it("blocks publish without content and a valid assessment", () => {
    expect(
      publishBlockers({
        activeContentCount: 0,
        assessmentType: null,
        questions: [],
      }),
    ).toEqual(["no content", "no assessment"]);
    expect(
      publishBlockers({
        activeContentCount: 1,
        assessmentType: "QUIZ",
        questions: [],
      }),
    ).toEqual(["no valid quiz question"]);
    expect(
      publishBlockers({
        activeContentCount: 1,
        assessmentType: "SUBMISSION",
        questions: [],
      }),
    ).toEqual([]);
  });

  it("detects a question already served in an attempt", () => {
    expect(questionUsedByAttempt("q1", ["q1", "q2"])).toBe(true);
    expect(questionUsedByAttempt("q3", ["q1", "q2"])).toBe(false);
  });
});
