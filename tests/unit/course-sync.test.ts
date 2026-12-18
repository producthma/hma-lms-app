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
import { planCourseSync, type DbContent, type DbCourse, type DbQuestion } from "@/server/services/sheetSync/planCourseSync";

const courseHeaders = ["coursecode", "title", "category", "status", "assessmenttype", "durationminutes"];
const contentHeaders = ["coursecode", "position", "type", "title", "url"];
const questionHeaders = ["coursecode", "questionno", "question", "optiona", "optionb", "correctoption"];
const linkHeaders = ["department", "kpiname", "coursecode"];

function course(code = "CS-101", status = "PUBLISHED", assessment = "QUIZ", duration = "45"): string[] {
  return [code, "Objection handling", "Sales", status, assessment, duration];
}

function plan(input: {
  courses?: string[][];
  content?: string[][];
  questions?: string[][];
  links?: string[][];
  dbCourses?: DbCourse[];
  dbContent?: DbContent[];
  dbQuestions?: DbQuestion[];
  kpis?: { departmentName: string; name: string }[];
}) {
  return planCourseSync({
    courses: input.courses ?? [courseHeaders, course()],
    content: input.content ?? [contentHeaders, ["CS-101", "1", "VIDEO", "Opening", "https://example.com/a"]],
    questions: input.questions ?? [questionHeaders, ["CS-101", "1", "First?", "Yes", "No", "A"]],
    links: input.links ?? [linkHeaders],
    dbCourses: input.dbCourses ?? [],
    dbContent: input.dbContent ?? [],
    dbQuestions: input.dbQuestions ?? [],
    dbLinks: [],
    kpis: input.kpis ?? [{ departmentName: "Sales", name: "Calls" }],
  });
}

describe("course sync", () => {
  it("EC-C01 keeps an unpublished-quality course as draft", () => {
    const noContent = plan({ content: [contentHeaders], questions: [questionHeaders] });
    expect(noContent.courses[0]?.status).toBe("DRAFT");
    expect(noContent.issues.some((issue) => issue.code === "COURSE_NOT_PUBLISHABLE")).toBe(true);

    const noAssessment = plan({
      courses: [courseHeaders, course("CS-101", "PUBLISHED", "")],
    });
    expect(noAssessment.courses[0]?.status).toBe("DRAFT");

    const noQuestions = plan({ questions: [questionHeaders] });
    expect(noQuestions.courses[0]?.status).toBe("DRAFT");
    expect(noQuestions.issues.some((issue) => issue.code === "COURSE_NOT_PUBLISHABLE" && issue.message.includes("no valid quiz question"))).toBe(true);
  });

  it("publishes a course that has content and a valid quiz", () => {
    const result = plan({});
    expect(result.courses[0]?.status).toBe("PUBLISHED");
    expect(result.issues.some((issue) => issue.code === "COURSE_NOT_PUBLISHABLE")).toBe(false);
  });

  it("EC-C06 updates a content link in place", () => {
    const result = plan({
      content: [contentHeaders, ["CS-101", "1", "VIDEO", "Opening", "https://example.com/new"]],
      dbContent: [{
        id: "content-1",
        courseCode: "CS-101",
        position: 1,
        type: "VIDEO",
        title: "Opening",
        url: "https://example.com/old",
        active: true,
      }],
    });
    expect(result.content[0]).toMatchObject({ existingId: "content-1", url: "https://example.com/new", active: true });
  });

  it("EC-C07 sets a removed content row inactive", () => {
    const result = plan({
      content: [contentHeaders, ["CS-101", "2", "LINK", "New", "https://example.com/new"]],
      dbContent: [{
        id: "content-1",
        courseCode: "CS-101",
        position: 1,
        type: "VIDEO",
        title: "Opening",
        url: "https://example.com/old",
        active: true,
      }],
    });
    expect(result.content.find((item) => item.existingId === "content-1")).toMatchObject({ active: false });
    const progress = contentProgress(["content-1"], ["content-2"]);
    expect(progress).toEqual({ viewed: 0, total: 1, progressPct: 0 });
  });

  it("EC-C08 keeps the content id when the title at that position changes", () => {
    const result = plan({
      content: [contentHeaders, ["CS-101", "1", "VIDEO", "Moved title", "https://example.com/a"]],
      dbContent: [{
        id: "content-1",
        courseCode: "CS-101",
        position: 1,
        type: "VIDEO",
        title: "Old title",
        url: "https://example.com/a",
        active: true,
      }],
    });
    expect(result.content[0]).toMatchObject({ existingId: "content-1", title: "Moved title", position: 1 });
  });

  it("EC-C09 updates the course that already owns the code", () => {
    const result = plan({
      courses: [courseHeaders, ["CS-101", "Renamed course", "Sales", "PUBLISHED", "QUIZ", "45"]],
      dbCourses: [{
        id: "course-1",
        courseCode: "CS-101",
        title: "Old",
        description: null,
        category: "Sales",
        skillTags: [],
        durationMinutes: 45,
        status: "PUBLISHED",
        assessmentType: "QUIZ",
        instructions: null,
        maxAttempts: 3,
        timeLimitMinutes: null,
      }],
    });
    expect(result.courses[0]).toMatchObject({ existingId: "course-1", title: "Renamed course" });
  });

  it("EC-C10 updates a question in place and keeps an attempt snapshot", () => {
    const result = plan({
      questions: [
        questionHeaders,
        ["CS-101", "1", "Edited?", "Yes", "No", "A"],
      ],
      dbQuestions: [{
        id: "question-1",
        courseCode: "CS-101",
        questionNo: 1,
        text: "First?",
        options: [{ id: "A", text: "Yes" }, { id: "B", text: "No" }],
        correctOptionId: "A",
        points: 1,
        active: true,
      }, {
        id: "question-2",
        courseCode: "CS-101",
        questionNo: 2,
        text: "Gone?",
        options: [{ id: "A", text: "Yes" }, { id: "B", text: "No" }],
        correctOptionId: "A",
        points: 1,
        active: true,
      }],
    });
    expect(result.questions.find((item) => item.questionNo === 1)).toMatchObject({ existingId: "question-1", text: "Edited?", active: true });
    expect(result.questions.find((item) => item.questionNo === 2)).toMatchObject({ existingId: "question-2", active: false });
    const served = questionsForAttempt(["question-2"], [
      { id: "question-1", active: true, text: "Edited?" },
      { id: "question-2", active: false, text: "Gone?" },
    ]);
    expect(served.map((item) => item.id)).toEqual(["question-2"]);
  });

  it("EC-C11 rejects a correct option that is blank", () => {
    const result = plan({
      questions: [questionHeaders, ["CS-101", "1", "First?", "Yes", "No", "C"]],
    });
    expect(result.courses[0]?.status).toBe("DRAFT");
    expect(result.issues.some((issue) => issue.tab === "QuizQuestions" && issue.code === "INVALID_VALUE")).toBe(true);
    expect(result.issues.some((issue) => issue.code === "COURSE_NOT_PUBLISHABLE")).toBe(true);
  });

  it("EC-C13 keeps emoji and long titles as entered", () => {
    const result = plan({
      courses: [courseHeaders, ["CS-101", "Pipeline 🚀 مرحبا", "Sales", "PUBLISHED", "QUIZ", "45"]],
    });
    expect(result.courses[0]?.title).toBe("Pipeline 🚀 مرحبا");
  });

  it("EC-C14 allows a blank or zero duration", () => {
    const blank = plan({ courses: [courseHeaders, course("CS-101", "PUBLISHED", "QUIZ", "")] });
    const zero = plan({ courses: [courseHeaders, course("CS-101", "PUBLISHED", "QUIZ", "0")] });
    expect(blank.courses[0]?.durationMinutes).toBeNull();
    expect(zero.courses[0]?.durationMinutes).toBe(0);
    expect(formatDuration(null)).toBe("—");
    expect(formatDuration(0)).toBe("—");
  });

  it("reports unknown links and applies a valid link", () => {
    const result = plan({
      links: [
        linkHeaders,
        ["Sales", "Missing", "CS-101"],
        ["Sales", "Calls", "CS-404"],
        ["Sales", "Calls", "CS-101"],
      ],
    });
    expect(result.issues.some((issue) => issue.code === "UNKNOWN_KPI")).toBe(true);
    expect(result.issues.some((issue) => issue.code === "UNKNOWN_COURSE")).toBe(true);
    expect(result.links).toEqual([{ kpiKey: "sales::calls", courseCode: "CS-101", existing: false }]);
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

  it("has no endpoint to edit a course", () => {
    expect(typeof courseRoutes.GET).toBe("function");
    expect("POST" in courseRoutes).toBe(false);
    expect("PUT" in courseRoutes).toBe(false);
    expect("PATCH" in courseRoutes).toBe(false);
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
