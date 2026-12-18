import type { IssueSeverity, SheetGrid, SyncIssueDraft, TabSummary } from "./types";

export type CourseStatusName = "DRAFT" | "PUBLISHED" | "ARCHIVED";
export type ContentKind = "VIDEO" | "DOCUMENT" | "LINK";
export type AssessmentKind = "QUIZ" | "SUBMISSION";

export type DbCourse = {
  id: string;
  courseCode: string;
  title: string;
  description: string | null;
  category: string;
  skillTags: string[];
  durationMinutes: number | null;
  status: CourseStatusName;
  assessmentType: AssessmentKind | null;
  instructions: string | null;
  maxAttempts: number;
  timeLimitMinutes: number | null;
};

export type DbContent = {
  id: string;
  courseCode: string;
  position: number;
  type: ContentKind;
  title: string;
  url: string;
  active: boolean;
};

export type DbQuestion = {
  id: string;
  courseCode: string;
  questionNo: number;
  text: string;
  options: { id: string; text: string }[];
  correctOptionId: string;
  points: number;
  active: boolean;
};

export type PlannedCourse = {
  existingId: string | null;
  courseCode: string;
  title: string;
  description: string | null;
  category: string;
  skillTags: string[];
  durationMinutes: number | null;
  status: CourseStatusName;
  assessmentType: AssessmentKind | null;
  instructions: string | null;
  maxAttempts: number;
  timeLimitMinutes: number | null;
  changed: boolean;
};

export type PlannedContent = {
  existingId: string | null;
  courseCode: string;
  position: number;
  type: ContentKind;
  title: string;
  url: string;
  active: boolean;
  changed: boolean;
};

export type PlannedQuestion = {
  existingId: string | null;
  courseCode: string;
  questionNo: number;
  text: string;
  options: { id: string; text: string }[];
  correctOptionId: string;
  points: number;
  active: boolean;
  changed: boolean;
};

export type PlannedLink = {
  kpiKey: string;
  courseCode: string;
  existing: boolean;
};

export type CourseSyncPlan = {
  issues: SyncIssueDraft[];
  applyCourses: boolean;
  applyContent: boolean;
  applyQuestions: boolean;
  applyLinks: boolean;
  courses: PlannedCourse[];
  content: PlannedContent[];
  questions: PlannedQuestion[];
  links: PlannedLink[];
  summary: {
    Courses: TabSummary;
    CourseContent: TabSummary;
    QuizQuestions: TabSummary;
    KpiCourseLinks: TabSummary;
  };
};

const COURSE_HEADERS = ["coursecode", "title", "category", "status"];
const CONTENT_HEADERS = ["coursecode", "position", "type", "title", "url"];
const QUESTION_HEADERS = ["coursecode", "questionno", "question", "optiona", "optionb", "correctoption"];
const LINK_HEADERS = ["department", "kpiname", "coursecode"];

export function planCourseSync(input: {
  courses?: SheetGrid;
  content?: SheetGrid;
  questions?: SheetGrid;
  links?: SheetGrid;
  dbCourses: DbCourse[];
  dbContent: DbContent[];
  dbQuestions: DbQuestion[];
  dbLinks: { kpiKey: string; courseCode: string }[];
  kpis: { departmentName: string; name: string }[];
}): CourseSyncPlan {
  const issues: SyncIssueDraft[] = [];
  const courseRows = readRows("Courses", input.courses, COURSE_HEADERS, "coursecode", input.dbCourses.length > 0, issues);
  const contentRows = readRows(
    "CourseContent",
    input.content,
    CONTENT_HEADERS,
    "coursecode",
    input.dbContent.length > 0,
    issues,
  );
  const questionRows = readRows(
    "QuizQuestions",
    input.questions,
    QUESTION_HEADERS,
    "coursecode",
    input.dbQuestions.length > 0,
    issues,
  );
  const linkRows = readRows("KpiCourseLinks", input.links, LINK_HEADERS, "coursecode", input.dbLinks.length > 0, issues);

  const courses = courseRows ? buildCourses(courseRows, input.dbCourses, issues) : [];
  const knownCodes = new Set(courses.map((course) => course.courseCode.toLowerCase()));
  for (const course of input.dbCourses) {
    if (!knownCodes.has(course.courseCode.toLowerCase())) {
      knownCodes.add(course.courseCode.toLowerCase());
    }
  }
  const sheetCodes = new Set(courses.map((course) => course.courseCode.toLowerCase()));
  const content = contentRows ? buildContent(contentRows, input.dbContent, knownCodes, sheetCodes, issues) : [];
  const questionPlan = questionRows ? buildQuestions(questionRows, input.dbQuestions, knownCodes, sheetCodes, issues) : null;
  const questions = questionPlan?.questions ?? [];
  if (courseRows) {
    applyPublishRules(courses, content, questions, questionPlan?.invalidCourses ?? new Set(), issues);
  }
  const links = linkRows ? buildLinks(linkRows, input.kpis, knownCodes, input.dbLinks, issues) : [];

  return {
    issues,
    applyCourses: courseRows !== null,
    applyContent: contentRows !== null,
    applyQuestions: questionRows !== null,
    applyLinks: linkRows !== null,
    courses: courseRows ? courses : [],
    content,
    questions,
    links,
    summary: {
      Courses: counts(
        "Courses",
        issues,
        courses.filter((course) => !course.existingId).length,
        courses.filter((course) => course.existingId && course.changed).length,
        courses.filter((course) => course.existingId && !course.changed).length,
      ),
      CourseContent: counts(
        "CourseContent",
        issues,
        content.filter((item) => item.active && !item.existingId).length,
        content.filter((item) => item.existingId && item.changed && item.active).length,
        content.filter((item) => item.existingId && !item.changed).length,
        content.filter((item) => !item.active).length,
      ),
      QuizQuestions: counts(
        "QuizQuestions",
        issues,
        questions.filter((item) => item.active && !item.existingId).length,
        questions.filter((item) => item.existingId && item.changed && item.active).length,
        questions.filter((item) => item.existingId && !item.changed).length,
        questions.filter((item) => !item.active).length,
      ),
      KpiCourseLinks: counts(
        "KpiCourseLinks",
        issues,
        links.filter((link) => !link.existing).length,
        0,
        links.filter((link) => link.existing).length,
      ),
    },
  };
}

function buildCourses(rows: Row[], existing: DbCourse[], issues: SyncIssueDraft[]): PlannedCourse[] {
  const seen = new Set<string>();
  const planned: PlannedCourse[] = [];
  for (const row of rows) {
    const courseCode = (row.coursecode ?? "").trim();
    const title = (row.title ?? "").trim();
    const category = (row.category ?? "").trim();
    const status = parseStatus(row.status ?? "");
    const durationRaw = (row.durationminutes ?? "").trim();
    const duration = durationRaw === "" ? null : integerOrNull(durationRaw);
    const assessmentType = parseAssessment(row.assessmenttype ?? "");
    const maxAttemptsRaw = (row.maxattempts ?? "").trim();
    const maxAttempts = maxAttemptsRaw === "" ? 3 : integerOrNull(maxAttemptsRaw);
    const timeRaw = (row.timelimitminutes ?? "").trim();
    const timeLimit = timeRaw === "" ? null : integerOrNull(timeRaw);
    if (!courseCode || !title || !category || !status || (durationRaw !== "" && duration === null) || (assessmentType === undefined) || maxAttempts === null || maxAttempts < 1 || (timeRaw !== "" && (timeLimit === null || timeLimit < 1))) {
      issues.push(make("ERROR", "Courses", rowNumber(row), courseCode || null, "INVALID_VALUE", "Course row is missing a required value or has an invalid value."));
      continue;
    }
    const key = courseCode.toLowerCase();
    if (seen.has(key)) {
      issues.push(make("ERROR", "Courses", rowNumber(row), courseCode, "DUPLICATE_KEY", "Duplicate course code."));
      continue;
    }
    seen.add(key);
    const current = existing.find((course) => course.courseCode.toLowerCase() === key);
    const next: PlannedCourse = {
      existingId: current?.id ?? null,
      courseCode,
      title,
      description: (row.description ?? "").trim() || null,
      category,
      skillTags: (row.skilltags ?? "").split(";").map((tag) => tag.trim()).filter(Boolean),
      durationMinutes: duration,
      status,
      assessmentType: assessmentType ?? null,
      instructions: (row.assessmentinstructions ?? "").trim() || null,
      maxAttempts,
      timeLimitMinutes: timeLimit,
      changed: true,
    };
    next.changed = !current || !sameCourse(current, next);
    planned.push(next);
  }
  for (const course of existing) {
    if (!seen.has(course.courseCode.toLowerCase())) {
      issues.push(make("WARNING", "Courses", null, course.courseCode, "MISSING_FROM_SHEET", `${course.courseCode} is not in the sheet and was left unchanged.`));
    }
  }
  return planned;
}

function buildContent(
  rows: Row[],
  existing: DbContent[],
  knownCodes: Set<string>,
  sheetCodes: Set<string>,
  issues: SyncIssueDraft[],
): PlannedContent[] {
  const seen = new Set<string>();
  const planned: PlannedContent[] = [];
  for (const row of rows) {
    const courseCode = (row.coursecode ?? "").trim();
    const position = integerOrNull(row.position ?? "");
    const type = parseContentType(row.type ?? "");
    const title = (row.title ?? "").trim();
    const url = (row.url ?? "").trim();
    if (!courseCode || position === null || position < 1 || !type || !title || !url) {
      if (courseCode && position !== null && position >= 1) {
        seen.add(`${courseCode.toLowerCase()}::${position}`);
      }
      issues.push(make("ERROR", "CourseContent", rowNumber(row), courseCode || null, "INVALID_VALUE", "Content row is missing a required value."));
      continue;
    }
    if (!knownCodes.has(courseCode.toLowerCase())) {
      issues.push(make("ERROR", "CourseContent", rowNumber(row), courseCode, "UNKNOWN_COURSE", "Course was not found."));
      continue;
    }
    const key = `${courseCode.toLowerCase()}::${position}`;
    if (seen.has(key)) {
      issues.push(make("ERROR", "CourseContent", rowNumber(row), key, "DUPLICATE_KEY", "Duplicate content position."));
      continue;
    }
    seen.add(key);
    const current = existing.find((item) => item.courseCode.toLowerCase() === courseCode.toLowerCase() && item.position === position);
    const next: PlannedContent = {
      existingId: current?.id ?? null,
      courseCode,
      position,
      type,
      title,
      url,
      active: true,
      changed: !current || current.title !== title || current.url !== url || current.type !== type || !current.active,
    };
    planned.push(next);
  }
  for (const item of existing) {
    const key = `${item.courseCode.toLowerCase()}::${item.position}`;
    if (!seen.has(key) && sheetCodes.has(item.courseCode.toLowerCase())) {
      planned.push({
        existingId: item.id,
        courseCode: item.courseCode,
        position: item.position,
        type: item.type,
        title: item.title,
        url: item.url,
        active: false,
        changed: item.active,
      });
    }
  }
  return planned;
}

function buildQuestions(
  rows: Row[],
  existing: DbQuestion[],
  knownCodes: Set<string>,
  sheetCodes: Set<string>,
  issues: SyncIssueDraft[],
): { questions: PlannedQuestion[]; invalidCourses: Set<string> } {
  const seen = new Set<string>();
  const invalidCourses = new Set<string>();
  const planned: PlannedQuestion[] = [];
  for (const row of rows) {
    const courseCode = (row.coursecode ?? "").trim();
    const questionNo = integerOrNull(row.questionno ?? "");
    const text = (row.question ?? "").trim();
    if (!courseCode || questionNo === null || questionNo < 1 || !text) {
      issues.push(make("ERROR", "QuizQuestions", rowNumber(row), courseCode || null, "INVALID_VALUE", "Question row is missing a required value."));
      continue;
    }
    if (!knownCodes.has(courseCode.toLowerCase())) {
      issues.push(make("ERROR", "QuizQuestions", rowNumber(row), courseCode, "UNKNOWN_COURSE", "Course was not found."));
      continue;
    }
    const key = `${courseCode.toLowerCase()}::${questionNo}`;
    if (seen.has(key)) {
      issues.push(make("ERROR", "QuizQuestions", rowNumber(row), key, "DUPLICATE_KEY", "Duplicate question number."));
      continue;
    }
    seen.add(key);
    const parsed = parseOptions(row);
    if (!parsed) {
      seen.add(key);
      invalidCourses.add(courseCode.toLowerCase());
      issues.push(make("ERROR", "QuizQuestions", rowNumber(row), key, "INVALID_VALUE", "Question needs at least two options and a correct option that is filled in."));
      continue;
    }
    const current = existing.find((item) => item.courseCode.toLowerCase() === courseCode.toLowerCase() && item.questionNo === questionNo);
    const points = integerOrNull(row.points ?? "") ?? 1;
    planned.push({
      existingId: current?.id ?? null,
      courseCode,
      questionNo,
      text,
      options: parsed.options,
      correctOptionId: parsed.correctOptionId,
      points,
      active: true,
      changed: !current || current.text !== text || current.correctOptionId !== parsed.correctOptionId || current.points !== points || !current.active || JSON.stringify(current.options) !== JSON.stringify(parsed.options),
    });
  }
  for (const item of existing) {
    const key = `${item.courseCode.toLowerCase()}::${item.questionNo}`;
    if (!seen.has(key) && sheetCodes.has(item.courseCode.toLowerCase())) {
      planned.push({
        existingId: item.id,
        courseCode: item.courseCode,
        questionNo: item.questionNo,
        text: item.text,
        options: item.options,
        correctOptionId: item.correctOptionId,
        points: item.points,
        active: false,
        changed: item.active,
      });
    }
  }
  return { questions: planned, invalidCourses };
}

function applyPublishRules(
  courses: PlannedCourse[],
  content: PlannedContent[],
  questions: PlannedQuestion[],
  invalidCourses: Set<string>,
  issues: SyncIssueDraft[],
) {
  for (const course of courses) {
    if (course.status !== "PUBLISHED") {
      continue;
    }
    const blockers: string[] = [];
    const code = course.courseCode.toLowerCase();
    const items = content.filter((item) => item.courseCode.toLowerCase() === code && item.active);
    const quiz = questions.filter((item) => item.courseCode.toLowerCase() === code && item.active);
    if (items.length === 0) {
      blockers.push("no content");
    }
    if (!course.assessmentType) {
      blockers.push("no assessment");
    } else if (course.assessmentType === "QUIZ" && invalidCourses.has(code)) {
      blockers.push("invalid quiz question");
    } else if (course.assessmentType === "QUIZ" && quiz.length === 0) {
      blockers.push("no valid quiz question");
    }
    if (blockers.length > 0) {
      course.status = "DRAFT";
      course.changed = true;
      issues.push(make("ERROR", "Courses", null, course.courseCode, "COURSE_NOT_PUBLISHABLE", `Stays draft: ${blockers.join(", ")}.`));
    }
  }
}

function buildLinks(
  rows: Row[],
  kpis: { departmentName: string; name: string }[],
  knownCodes: Set<string>,
  existing: { kpiKey: string; courseCode: string }[],
  issues: SyncIssueDraft[],
): PlannedLink[] {
  const seen = new Set<string>();
  const planned: PlannedLink[] = [];
  for (const row of rows) {
    const department = (row.department ?? "").trim();
    const kpiName = (row.kpiname ?? "").trim();
    const courseCode = (row.coursecode ?? "").trim();
    if (!department || !kpiName || !courseCode) {
      issues.push(make("ERROR", "KpiCourseLinks", rowNumber(row), courseCode || null, "INVALID_VALUE", "Link row is missing a required value."));
      continue;
    }
    const kpiKey = `${department.toLowerCase()}::${kpiName.toLowerCase()}`;
    const key = `${kpiKey}::${courseCode.toLowerCase()}`;
    if (seen.has(key)) {
      issues.push(make("ERROR", "KpiCourseLinks", rowNumber(row), courseCode, "DUPLICATE_KEY", "Duplicate KPI course link."));
      continue;
    }
    seen.add(key);
    if (!kpis.some((kpi) => `${kpi.departmentName.toLowerCase()}::${kpi.name.toLowerCase()}` === kpiKey)) {
      issues.push(make("ERROR", "KpiCourseLinks", rowNumber(row), courseCode, "UNKNOWN_KPI", "KPI was not found."));
      continue;
    }
    if (!knownCodes.has(courseCode.toLowerCase())) {
      issues.push(make("ERROR", "KpiCourseLinks", rowNumber(row), courseCode, "UNKNOWN_COURSE", "Course was not found."));
      continue;
    }
    planned.push({
      kpiKey,
      courseCode,
      existing: existing.some((link) => link.kpiKey === kpiKey && link.courseCode.toLowerCase() === courseCode.toLowerCase()),
    });
  }
  for (const link of existing) {
    const key = `${link.kpiKey}::${link.courseCode.toLowerCase()}`;
    if (!seen.has(key)) {
      issues.push(make("WARNING", "KpiCourseLinks", null, link.courseCode, "MISSING_FROM_SHEET", `${link.courseCode} link was left unchanged.`));
    }
  }
  return planned;
}

function sameCourse(current: DbCourse, next: PlannedCourse): boolean {
  return current.title === next.title
    && current.description === next.description
    && current.category === next.category
    && JSON.stringify(current.skillTags) === JSON.stringify(next.skillTags)
    && current.durationMinutes === next.durationMinutes
    && current.status === next.status
    && current.assessmentType === next.assessmentType
    && current.instructions === next.instructions
    && current.maxAttempts === next.maxAttempts
    && current.timeLimitMinutes === next.timeLimitMinutes;
}

function parseStatus(value: string): CourseStatusName | null {
  const normalized = value.trim().toUpperCase();
  return normalized === "DRAFT" || normalized === "PUBLISHED" || normalized === "ARCHIVED" ? normalized : null;
}

function parseAssessment(value: string): AssessmentKind | null | undefined {
  const normalized = value.trim().toUpperCase();
  if (!normalized) {
    return null;
  }
  return normalized === "QUIZ" || normalized === "SUBMISSION" ? normalized : undefined;
}

function parseContentType(value: string): ContentKind | null {
  const normalized = value.trim().toUpperCase();
  return normalized === "VIDEO" || normalized === "DOCUMENT" || normalized === "LINK" ? normalized : null;
}

function parseOptions(row: Row): { options: { id: string; text: string }[]; correctOptionId: string } | null {
  const letters = ["A", "B", "C", "D", "E", "F"];
  const options = letters.flatMap((letter) => {
    const text = (row[`option${letter.toLowerCase()}`] ?? "").trim();
    return text ? [{ id: letter, text }] : [];
  });
  const correct = (row.correctoption ?? "").trim().toUpperCase();
  if (options.length < 2 || !options.some((option) => option.id === correct)) {
    return null;
  }
  return { options, correctOptionId: correct };
}

type Row = Record<string, string>;

function rowNumber(row: Row): number {
  return Number(row.__row);
}

function readRows(
  tab: string,
  grid: SheetGrid | undefined,
  required: string[],
  keyHeader: string,
  dbHasRows: boolean,
  issues: SyncIssueDraft[],
): Row[] | null {
  if (!grid || grid.length === 0) {
    if (dbHasRows) {
      issues.push(make("ERROR", tab, null, null, "SAFETY_STOP_EMPTY", `${tab} is missing or empty while records exist.`));
    }
    return null;
  }
  const headers = grid[0].map((cell) => cell.trim().toLowerCase());
  const missing = required.filter((header) => !headers.includes(header));
  if (missing.length > 0) {
    issues.push(make("ERROR", tab, 1, null, "TAB_HEADER_MISSING", `Missing header: ${missing.join(", ")}.`));
    return null;
  }
  const rows: Row[] = [];
  for (let index = 1; index < grid.length; index += 1) {
    const raw = grid[index] ?? [];
    if (raw.every((cell) => cell.trim() === "")) {
      continue;
    }
    const record: Record<string, string> = {};
    headers.forEach((header, column) => {
      if (header) {
        record[header] = (raw[column] ?? "").trim();
      }
    });
    if ((record[keyHeader] ?? "").startsWith("#")) {
      continue;
    }
    rows.push({ ...record, __row: String(index + 1) });
  }
  return rows;
}

function counts(
  tab: string,
  issues: SyncIssueDraft[],
  created: number,
  updated: number,
  unchanged = 0,
  deactivated = 0,
): TabSummary {
  return {
    created,
    updated,
    unchanged,
    deactivated,
    errors: issues.filter((issue) => issue.tab === tab && issue.severity === "ERROR").length,
  };
}

function integerOrNull(value: string): number | null {
  const trimmed = value.trim();
  if (!/^\d+$/.test(trimmed)) {
    return null;
  }
  return Number(trimmed);
}

function make(
  severity: IssueSeverity,
  tab: string,
  rowNumber: number | null,
  rowKey: string | null,
  code: string,
  message: string,
): SyncIssueDraft {
  return { severity, tab, rowNumber, rowKey, code, message };
}
