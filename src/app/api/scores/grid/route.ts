import { z } from "zod";

import { requireUser } from "@/server/auth/currentUser";
import { handle, ok } from "@/server/lib/response";
import { scoreGrid } from "@/server/services/score.service";

const querySchema = z.object({
  cycleKey: z.string().min(1),
  departmentId: z.string().optional(),
});

export const GET = handle(async (request: Request) => {
  const actor = await requireUser();
  const query = querySchema.parse(Object.fromEntries(new URL(request.url).searchParams));
  return ok(await scoreGrid(actor, query.cycleKey, query.departmentId));
});
