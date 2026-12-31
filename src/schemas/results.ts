import { z } from "zod";

export const resultEntrySchema = z.object({
  userId: z.string().min(1),
  kpiId: z.string().min(1),
  cycleKey: z.string().trim().min(1),
  value: z.number(),
  note: z.string().trim().max(500).nullable().optional(),
  reason: z.string().trim().max(500).nullable().optional(),
});

export const resultGridSchema = z.object({
  departmentId: z.string().min(1).optional(),
  cycleKey: z.string().trim().min(1),
  confirm: z.boolean().optional(),
  entries: z.array(resultEntrySchema).min(1),
});

export const scoreReasonSchema = z.object({
  userId: z.string().min(1),
  kpiId: z.string().min(1),
  cycleKey: z.string().trim().min(1),
  reason: z.string().trim().min(1).max(500),
});

export type ResultEntryInput = z.infer<typeof resultEntrySchema>;
export type ResultGridInput = z.infer<typeof resultGridSchema>;
export type ScoreReasonInput = z.infer<typeof scoreReasonSchema>;
