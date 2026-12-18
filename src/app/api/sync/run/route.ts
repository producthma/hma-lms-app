import { z } from "zod";

import { requireUser } from "@/server/auth/currentUser";
import { AppError } from "@/server/lib/errors";
import { consumeRateLimit } from "@/server/lib/rateLimit";
import { handle, ok } from "@/server/lib/response";
import { assertAdmin } from "@/server/policies/access";
import { runSync } from "@/server/services/sheetSync/runSync";

const bodySchema = z.object({ force: z.boolean().optional() });

export const POST = handle(async (request: Request) => {
  const actor = await requireUser();
  assertAdmin(actor);
  if (!consumeRateLimit(`sync:${actor.id}`, 1, 60_000)) {
    throw new AppError("BUSINESS_RULE", "Sync can only be started once a minute.", {
      code: "SYNC_RATE_LIMITED",
    });
  }
  const json: unknown = await request.json().catch(() => ({}));
  const body = bodySchema.parse(json);
  const result = await runSync({
    trigger: "MANUAL",
    actorId: actor.id,
    force: body.force ?? false,
  });
  return ok(result);
});
