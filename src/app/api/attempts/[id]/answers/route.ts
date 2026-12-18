import { z } from "zod";

import { requireUser } from "@/server/auth/currentUser";
import { handle, ok } from "@/server/lib/response";
import { saveAnswers } from "@/server/services/attempt.service";

const bodySchema = z.object({ answers: z.record(z.string(), z.string()) });
type Context = { params: Promise<{ id: string }> };

export const PATCH = handle<Context>(async (request, context) => {
  const actor = await requireUser();
  const { id } = await context.params;
  const body = bodySchema.parse(await request.json());
  return ok(await saveAnswers(actor, id, body.answers));
});
