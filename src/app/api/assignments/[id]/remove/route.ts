import { z } from "zod";

import { requireUser } from "@/server/auth/currentUser";
import { handle, ok } from "@/server/lib/response";
import { removeAssignment } from "@/server/services/assignment.service";

const bodySchema = z.object({ reason: z.string().min(1) });
type Context = { params: Promise<{ id: string }> };

export const POST = handle<Context>(async (request, context) => {
  const actor = await requireUser();
  const { id } = await context.params;
  const body = bodySchema.parse(await request.json());
  return ok(await removeAssignment(actor, id, body.reason));
});
