import { z } from "zod";

const contentType = z.enum(["VIDEO", "DOCUMENT", "LINK"]);
const assessmentType = z.enum(["QUIZ", "SUBMISSION"]);

export const createCourseSchema = z.object({
  courseCode: z.string().trim().min(1).max(40),
  title: z.string().trim().min(1).max(160),
  description: z.string().trim().max(2000).nullable().optional(),
  category: z.string().trim().min(1).max(80),
  skillTags: z.array(z.string()).optional(),
  durationMinutes: z.number().int().nullable().optional(),
});

export const deleteCourseSchema = z.object({
  courseCode: z.string().trim().min(1).max(40),
});

export const updateCourseSchema = z.object({
  title: z.string().trim().min(1).max(160).optional(),
  description: z.string().trim().max(2000).nullable().optional(),
  category: z.string().trim().min(1).max(80).optional(),
  skillTags: z.array(z.string()).optional(),
  durationMinutes: z.number().int().nullable().optional(),
  status: z.enum(["DRAFT", "PUBLISHED", "ARCHIVED"]).optional(),
});

export const courseContentSchema = z.object({
  type: contentType,
  title: z.string().trim().min(1).max(160),
  url: z.string().trim().min(1).max(2000),
});

export const updateCourseContentSchema = z.object({
  type: contentType.optional(),
  title: z.string().trim().min(1).max(160).optional(),
  url: z.string().trim().min(1).max(2000).optional(),
  position: z.number().int().positive().optional(),
  active: z.boolean().optional(),
});

export const courseAssessmentSchema = z.object({
  type: assessmentType,
  instructions: z.string().trim().max(2000).nullable().optional(),
  maxAttempts: z.number().int().min(1).max(20).optional(),
  timeLimitMinutes: z.number().int().min(1).max(600).nullable().optional(),
});

export const courseQuestionSchema = z.object({
  text: z.string().trim().min(1).max(500),
  options: z.array(z.object({
    id: z.string().trim().min(1).max(20),
    text: z.string().trim().min(1).max(200),
  })).min(2),
  correctOptionId: z.string().trim().min(1).max(20),
  points: z.number().int().min(1).max(100).optional(),
});

export const updateCourseQuestionSchema = z.object({
  text: z.string().trim().min(1).max(500).optional(),
  options: z.array(z.object({
    id: z.string().trim().min(1).max(20),
    text: z.string().trim().min(1).max(200),
  })).min(2).optional(),
  correctOptionId: z.string().trim().min(1).max(20).optional(),
  points: z.number().int().min(1).max(100).optional(),
  active: z.boolean().optional(),
});

export type CreateCourseInput = z.infer<typeof createCourseSchema>;
export type UpdateCourseInput = z.infer<typeof updateCourseSchema>;
export type DeleteCourseInput = z.infer<typeof deleteCourseSchema>;
export type CourseContentInput = z.infer<typeof courseContentSchema>;
export type UpdateCourseContentInput = z.infer<typeof updateCourseContentSchema>;
export type CourseAssessmentInput = z.infer<typeof courseAssessmentSchema>;
export type CourseQuestionInput = z.infer<typeof courseQuestionSchema>;
export type UpdateCourseQuestionInput = z.infer<typeof updateCourseQuestionSchema>;
