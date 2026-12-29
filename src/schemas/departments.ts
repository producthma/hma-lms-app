import { z } from "zod";

export const createDepartmentSchema = z.object({
  name: z.string().trim().min(1).max(80),
  managerId: z.string().min(1).nullable().optional(),
});

export const updateDepartmentSchema = z.object({
  name: z.string().trim().min(1).max(80).optional(),
  managerId: z.string().min(1).nullable().optional(),
  status: z.enum(["ACTIVE", "ARCHIVED"]).optional(),
});

export type CreateDepartmentInput = z.infer<typeof createDepartmentSchema>;
export type UpdateDepartmentInput = z.infer<typeof updateDepartmentSchema>;
