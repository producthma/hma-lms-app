import { z } from "zod";

import { requireUser } from "@/server/auth/currentUser";
import { handle, ok } from "@/server/lib/response";
import { listKpis } from "@/server/services/kpi.service";

const querySchema = z.object({
  departmentId: z.string().optional(),
  status: z.enum(["ACTIVE", "ARCHIVED"]).optional(),
});

export const GET = handle(async (request: Request) => {
  const actor = await requireUser();
  const query = querySchema.parse(Object.fromEntries(new URL(request.url).searchParams));
  return ok(await listKpis(actor, query));
});
