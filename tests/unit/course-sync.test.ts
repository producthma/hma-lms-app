import { describe, expect, it } from "vitest";

import * as courseRoutes from "@/app/api/courses/route";
import { embedTarget } from "@/lib/contentLinks";
import {
  contentProgress,
  filterLibrary,
  formatDuration,
  questionsForAttempt,
  selfEnrollDecision,
  visibleInLibrary,
  type LibraryCourse,
} from "@/server/lib/courseRules";

describe("course library rules", () => {
  it("keeps a blank or zero duration as an em dash", () => {
    expect(formatDuration(null)).toBe("—");
    expect(formatDuration(0)).toBe("—");
  });

  it("keeps a question already served in an attempt", () => {
    const served = questionsForAttempt(["question-2"], [
      { id: "question-1", active: true, text: "Edited?" },
      { id: "question-2", active: false, text: "Gone?" },
    ]);
    expect(served.map((item) => item.id)).toEqual(["question-2"]);
  });

  it("hides draft and archived courses from the library", () => {
    const courses: LibraryCourse[] = [
      libraryCourse("published", "PUBLISHED"),
      libraryCourse("draft", "DRAFT"),
      libraryCourse("archived", "ARCHIVED"),
    ];
    expect(visibleInLibrary("PUBLISHED")).toBe(true);
    expect(filterLibrary(courses, {}).map((course) => course.id)).toEqual(["published"]);
  });

  it("EC-C02 rejects enrollment in an archived course and opens an active one", () => {
    expect(selfEnrollDecision({ courseStatus: "ARCHIVED", hasActiveAssignment: false })).toBe("rejected");
    expect(selfEnrollDecision({ courseStatus: "DRAFT", hasActiveAssignment: false })).toBe("rejected");
    expect(selfEnrollDecision({ courseStatus: "PUBLISHED", hasActiveAssignment: true })).toBe("open");
    expect(selfEnrollDecision({ courseStatus: "PUBLISHED", hasActiveAssignment: false })).toBe("create");
  });

  it("EC-C04 embeds YouTube and Drive and leaves other links to open in a tab", () => {
    expect(embedTarget("https://www.youtube.com/watch?v=abc123")?.src).toBe("https://www.youtube.com/embed/abc123");
    expect(embedTarget("https://youtu.be/abc123")?.src).toBe("https://www.youtube.com/embed/abc123");
    expect(embedTarget("https://drive.google.com/file/d/file123/view")?.src).toBe("https://drive.google.com/file/d/file123/preview");
    expect(embedTarget("https://example.com/notes.pdf")).toBeNull();
  });

  it("EC-C05 records a viewed item without a watch duration", () => {
    expect(contentProgress(["a"], ["a", "b"])).toEqual({ viewed: 1, total: 2, progressPct: 50 });
  });

  it("lets an admin create a course and keeps delete off the catalogue route", () => {
    expect(typeof courseRoutes.GET).toBe("function");
    expect("POST" in courseRoutes).toBe(true);
    expect("PUT" in courseRoutes).toBe(false);
    expect("DELETE" in courseRoutes).toBe(false);
  });
});

function libraryCourse(id: string, status: LibraryCourse["status"]): LibraryCourse {
  return {
    id,
    title: id,
    category: "Sales",
    skillTags: [],
    durationMinutes: 10,
    status,
    createdAt: "2026-12-01T00:00:00.000Z",
    formats: ["VIDEO"],
    kpiIds: [],
    departmentIds: [],
  };
}
