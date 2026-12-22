import { z } from "zod";

import { requireUser } from "@/server/auth/currentUser";
import { handle, ok } from "@/server/lib/response";
import { updateSetting } from "@/server/services/settings.service";

const bodySchema = z.object({ value: z.unknown() });
type Context = { params: Promise<{ key: string }> };

export const PUT = handle<Context>(async (request, context) => {
  const actor = await requireUser();
  const { key } = await context.params;
  const body = bodySchema.parse(await request.json());
  return ok(await updateSetting(actor, key, body.value));
});
