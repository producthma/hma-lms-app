import { z } from "zod";

export const createKpiSchema = z.object({
  departmentId: z.string().min(1).optional(),
  name: z.string().trim().min(1).max(120),
  description: z.string().trim().max(500).nullable().optional(),
  unit: z.string().trim().min(1).max(40),
  direction: z.enum(["HIGHER_IS_BETTER", "LOWER_IS_BETTER"]),
  target: z.number(),
  thresholdPct: z.number().int(),
  frequency: z.enum(["MONTHLY", "QUARTERLY"]),
  consecutiveCycles: z.number().int().optional(),
  deadlineDays: z.number().int().optional(),
  mandatory: z.boolean().optional(),
  weight: z.number().nullable().optional(),
});

export const updateKpiSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  description: z.string().trim().max(500).nullable().optional(),
  unit: z.string().trim().min(1).max(40).optional(),
  direction: z.enum(["HIGHER_IS_BETTER", "LOWER_IS_BETTER"]).optional(),
  target: z.number().optional(),
  thresholdPct: z.number().int().optional(),
  frequency: z.enum(["MONTHLY", "QUARTERLY"]).optional(),
  consecutiveCycles: z.number().int().optional(),
  deadlineDays: z.number().int().optional(),
  mandatory: z.boolean().optional(),
  weight: z.number().nullable().optional(),
  status: z.enum(["ACTIVE", "ARCHIVED"]).optional(),
});

export const kpiCourseLinkSchema = z.object({
  courseId: z.string().min(1),
});

export const kpiExclusionSchema = z.object({
  userId: z.string().min(1),
  reason: z.string().trim().max(200).nullable().optional(),
});

export type CreateKpiInput = z.infer<typeof createKpiSchema>;
export type UpdateKpiInput = z.infer<typeof updateKpiSchema>;
export type KpiCourseLinkInput = z.infer<typeof kpiCourseLinkSchema>;
export type KpiExclusionInput = z.infer<typeof kpiExclusionSchema>;
