import { z } from "zod";

const sortFields = ["name", "email", "role", "status", "createdAt"] as const;

function emptyToUndefined(value: unknown): unknown {
  if (typeof value === "string" && value.trim() === "") {
    return undefined;
  }
  return value;
}

function flag(value: unknown): boolean {
  return value === "true" || value === true;
}

export const listUsersSchema = z.object({
  q: z.preprocess(emptyToUndefined, z.string().trim().optional()),
  role: z.preprocess(
    emptyToUndefined,
    z.enum(["EMPLOYEE", "MANAGER", "ADMIN"]).optional(),
  ),
  departmentId: z.preprocess(emptyToUndefined, z.string().min(1).optional()),
  managerId: z.preprocess(emptyToUndefined, z.string().min(1).optional()),
  status: z.preprocess(
    emptyToUndefined,
    z.enum(["ACTIVE", "INACTIVE"]).optional(),
  ),
  welcomePending: z.preprocess(flag, z.boolean()),
  includeInactive: z.preprocess(flag, z.boolean()),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
  sort: z.preprocess(
    emptyToUndefined,
    z
      .string()
      .regex(/^[a-zA-Z]+:(asc|desc)$/)
      .refine((value) => {
        const field = value.split(":")[0];
        return (sortFields as readonly string[]).includes(field ?? "");
      }, "Invalid sort")
      .optional(),
  ),
});

export const sendWelcomeSchema = z.object({
  userIds: z.array(z.string().min(1)).optional(),
});

export type ListUsersQuery = z.infer<typeof listUsersSchema>;
