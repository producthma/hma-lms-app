import { z } from "zod";

import { requireUser } from "@/server/auth/currentUser";
import { handle, ok } from "@/server/lib/response";
import { getAssignment, updateAssignment } from "@/server/services/assignment.service";

const bodySchema = z.object({
  deadline: z.string().nullable().optional(),
  mandatory: z.boolean().optional(),
});

type Context = { params: Promise<{ id: string }> };

export const GET = handle<Context>(async (_request, context) => {
  const actor = await requireUser();
  const { id } = await context.params;
  return ok(await getAssignment(actor, id));
});

export const PATCH = handle<Context>(async (request, context) => {
  const actor = await requireUser();
  const { id } = await context.params;
  const body = bodySchema.parse(await request.json());
  return ok(await updateAssignment(actor, id, body));
});
