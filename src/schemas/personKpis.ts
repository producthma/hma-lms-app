import { z } from "zod";

export const personKpiAssignSchema = z.object({
  kpiId: z.string().min(1),
  personalTarget: z.number().optional(),
});

export const personKpiTargetSchema = z.object({
  personalTarget: z.number(),
});

export const kpiPersonalTargetsBulkSchema = z.object({
  personalTarget: z.number(),
});

export type PersonKpiAssignInput = z.infer<typeof personKpiAssignSchema>;
export type PersonKpiTargetInput = z.infer<typeof personKpiTargetSchema>;
export type KpiPersonalTargetsBulkInput = z.infer<typeof kpiPersonalTargetsBulkSchema>;
