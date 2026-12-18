import { z } from "zod";

import { requireUser } from "@/server/auth/currentUser";
import { handle, ok } from "@/server/lib/response";
import { listScores } from "@/server/services/score.service";

const querySchema = z.object({
  userId: z.string().optional(),
  kpiId: z.string().optional(),
  cycleKey: z.string().optional(),
  departmentId: z.string().optional(),
});

export const GET = handle(async (request: Request) => {
  const actor = await requireUser();
  const query = querySchema.parse(Object.fromEntries(new URL(request.url).searchParams));
  return ok(await listScores(actor, query));
});
