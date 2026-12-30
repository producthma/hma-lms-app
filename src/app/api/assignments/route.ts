import { z } from "zod";

import { requireUser } from "@/server/auth/currentUser";
import { handle, ok } from "@/server/lib/response";
import { assignTraining, listAssignments } from "@/server/services/assignment.service";

const querySchema = z.object({
  userId: z.string().optional(),
  courseId: z.string().optional(),
  status: z.enum(["ASSIGNED", "IN_PROGRESS", "PENDING_REVIEW", "COMPLETED", "FAILED", "REMOVED", "CANCELLED"]).optional(),
  source: z.enum(["KPI_AUTO", "MANAGER", "SELF"]).optional(),
  kpiId: z.string().optional(),
  overdue: z.enum(["true", "false"]).optional(),
  from: z.string().optional(),
  to: z.string().optional(),
});

const bodySchema = z.object({
  userId: z.string().min(1).optional(),
  userIds: z.array(z.string().min(1)).optional(),
  target: z.enum(["ALL_EMPLOYEES", "ALL_MANAGERS", "DEPARTMENT", "INDIVIDUALS"]).optional(),
  courseId: z.string().min(1),
  deadline: z.string().nullable().optional(),
  mandatory: z.boolean().optional(),
  kpiId: z.string().nullable().optional(),
});

export const GET = handle(async (request: Request) => {
  const actor = await requireUser();
  const query = querySchema.parse(Object.fromEntries(new URL(request.url).searchParams));
  return ok(await listAssignments(actor, {
    ...query,
    overdue: query.overdue === "true",
    from: query.from ? new Date(query.from) : undefined,
    to: query.to ? new Date(query.to) : undefined,
  }));
});

export const POST = handle(async (request: Request) => {
  const actor = await requireUser();
  const body = bodySchema.parse(await request.json());
  return ok(await assignTraining(actor, body), 201);
});
