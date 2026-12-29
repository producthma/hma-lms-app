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

const optionalId = z.string().min(1).nullable().optional();
const optionalText = z.string().trim().max(80).nullable().optional();

export const createUserSchema = z.object({
  name: z.string().trim().min(1).max(120),
  email: z.string().trim().email().max(200),
  role: z.enum(["EMPLOYEE", "MANAGER", "ADMIN"]),
  departmentId: optionalId,
  managerId: optionalId,
  jobTitle: optionalText,
  employeeCode: optionalText,
});

export const updateUserSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  email: z.string().trim().email().max(200).optional(),
  role: z.enum(["EMPLOYEE", "MANAGER", "ADMIN"]).optional(),
  departmentId: optionalId,
  managerId: optionalId,
  jobTitle: optionalText,
  employeeCode: optionalText,
});

export type CreateUserInput = z.infer<typeof createUserSchema>;
export type UpdateUserInput = z.infer<typeof updateUserSchema>;

export type ListUsersQuery = z.infer<typeof listUsersSchema>;
