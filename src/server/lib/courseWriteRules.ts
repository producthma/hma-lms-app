import type { Role } from "@prisma/client";

import { AppError } from "@/server/lib/errors";

export type CourseActor = {
  id: string;
  role: Role;
  departmentId: string | null;
};

export type ContentKind = "VIDEO" | "DOCUMENT" | "LINK";
export type AssessmentKind = "QUIZ" | "SUBMISSION";
export type CourseStatusName = "DRAFT" | "PUBLISHED" | "ARCHIVED";

export type QuestionOption = { id: string; text: string };

export function assertCanEditCourses(actor: CourseActor): void {
  if (actor.role !== "ADMIN" && actor.role !== "MANAGER") {
    throw new AppError("FORBIDDEN", "Only an admin or manager can edit courses");
  }
}

export function assertCourseEditable(status: CourseStatusName): void {
  if (status === "ARCHIVED") {
    throw new AppError("BUSINESS_RULE", "Restore this course before editing it");
  }
}

export function assertCourseCode(value: string): string {
  const code = value.trim();
  if (!code || code.length > 40) {
    throw new AppError("VALIDATION_ERROR", "Course code is required and must be 40 characters or fewer");
  }
  return code;
}

export function assertCourseTitle(value: string): string {
  const title = value.trim();
  if (!title || title.length > 160) {
    throw new AppError("VALIDATION_ERROR", "Title is required and must be 160 characters or fewer");
  }
  return title;
}

export function assertCourseCategory(value: string): string {
  const category = value.trim();
  if (!category || category.length > 80) {
    throw new AppError("VALIDATION_ERROR", "Category is required and must be 80 characters or fewer");
  }
  return category;
}

export function normalizeTags(tags: string[] | undefined): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const tag of tags ?? []) {
    const cleaned = tag.trim();
    if (!cleaned) {
      continue;
    }
    const key = cleaned.toLowerCase();
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);
    result.push(cleaned);
  }
  return result;
}

export function assertDuration(value: number | null | undefined): number | null {
  if (value == null) {
    return null;
  }
  if (!Number.isInteger(value) || value < 1 || value > 10080) {
    throw new AppError("VALIDATION_ERROR", "Duration must be a whole number of minutes from 1 to 10080");
  }
  return value;
}

export function assertContentUrl(value: string): string {
  const url = value.trim();
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      throw new Error("protocol");
    }
  } catch {
    throw new AppError("VALIDATION_ERROR", "Content must be an http or https link");
  }
  return url;
}

export function assertContentTitle(value: string): string {
  const title = value.trim();
  if (!title || title.length > 160) {
    throw new AppError("VALIDATION_ERROR", "Content title is required and must be 160 characters or fewer");
  }
  return title;
}

export function assertQuestionText(value: string): string {
  const text = value.trim();
  if (!text || text.length > 500) {
    throw new AppError("VALIDATION_ERROR", "Question text is required and must be 500 characters or fewer");
  }
  return text;
}

export function assertQuestionOptions(options: QuestionOption[], correctOptionId: string): {
  options: QuestionOption[];
  correctOptionId: string;
} {
  const cleaned = options.map((option) => ({
    id: option.id.trim(),
    text: option.text.trim(),
  }));
  if (cleaned.length < 2) {
    throw new AppError("VALIDATION_ERROR", "A question needs at least two options");
  }
  const ids = new Set<string>();
  for (const option of cleaned) {
    if (!option.id || !option.text) {
      throw new AppError("VALIDATION_ERROR", "Every option needs an id and text");
    }
    if (ids.has(option.id)) {
      throw new AppError("VALIDATION_ERROR", "Option ids must be unique");
    }
    ids.add(option.id);
  }
  const correct = correctOptionId.trim();
  if (!ids.has(correct)) {
    throw new AppError("VALIDATION_ERROR", "The correct option must match one of the options");
  }
  return { options: cleaned, correctOptionId: correct };
}

export function publishBlockers(input: {
  activeContentCount: number;
  assessmentType: AssessmentKind | null;
  questions: { active: boolean; options: QuestionOption[]; correctOptionId: string }[];
}): string[] {
  const blockers: string[] = [];
  if (input.activeContentCount < 1) {
    blockers.push("no content");
  }
  if (!input.assessmentType) {
    blockers.push("no assessment");
    return blockers;
  }
  if (input.assessmentType === "QUIZ") {
    const active = input.questions.filter((question) => question.active);
    if (active.length === 0) {
      blockers.push("no valid quiz question");
    }
    for (const question of active) {
      try {
        assertQuestionOptions(question.options, question.correctOptionId);
      } catch {
        blockers.push("invalid quiz question");
        break;
      }
    }
  }
  return blockers;
}

export function questionUsedByAttempt(questionId: string, questionIds: unknown): boolean {
  return Array.isArray(questionIds) && questionIds.includes(questionId);
}
