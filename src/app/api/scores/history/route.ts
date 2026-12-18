import { z } from "zod";

import { requireUser } from "@/server/auth/currentUser";
import { handle, ok } from "@/server/lib/response";
import { scoreHistory } from "@/server/services/score.service";

const querySchema = z.object({
  userId: z.string().min(1),
  kpiId: z.string().min(1),
});

export const GET = handle(async (request: Request) => {
  const actor = await requireUser();
  const query = querySchema.parse(Object.fromEntries(new URL(request.url).searchParams));
  return ok(await scoreHistory(actor, query.userId, query.kpiId));
});
