import { z } from "zod";

import { requireUser } from "@/server/auth/currentUser";
import { handle, ok } from "@/server/lib/response";
import { gradeSubmission } from "@/server/services/attempt.service";

const bodySchema = z.object({ scorePct: z.number().min(0).max(100), feedback: z.string().optional() });
type Context = { params: Promise<{ id: string }> };

export const POST = handle<Context>(async (request, context) => {
  const actor = await requireUser();
  const { id } = await context.params;
  const body = bodySchema.parse(await request.json());
  return ok(await gradeSubmission(actor, id, body.scorePct, body.feedback));
});
