import { z } from "zod";

import { resultEntrySchema } from "@/schemas/results";
import { requireUser } from "@/server/auth/currentUser";
import { handle, ok } from "@/server/lib/response";
import { confirmResult, getResultGrid, saveResultDraft } from "@/server/services/result.service";

const querySchema = z.object({
  departmentId: z.string().optional(),
  cycleKey: z.string().optional(),
});

const writeSchema = resultEntrySchema.extend({
  confirm: z.boolean().optional(),
});

export const GET = handle(async (request: Request) => {
  const actor = await requireUser();
  const query = querySchema.parse(Object.fromEntries(new URL(request.url).searchParams));
  return ok(await getResultGrid(actor, query));
});

export const POST = handle(async (request: Request) => {
  const actor = await requireUser();
  const body = writeSchema.parse(await request.json());
  const saved = body.confirm ? await confirmResult(actor, body) : await saveResultDraft(actor, body);
  return ok(saved, body.confirm ? 200 : 201);
});
