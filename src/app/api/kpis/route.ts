import { z } from "zod";

import { createKpiSchema } from "@/schemas/kpis";
import { requireUser } from "@/server/auth/currentUser";
import { handle, ok } from "@/server/lib/response";
import { createKpi, listKpis } from "@/server/services/kpi.service";

const querySchema = z.object({
  departmentId: z.string().optional(),
  status: z.enum(["ACTIVE", "ARCHIVED"]).optional(),
});

export const GET = handle(async (request: Request) => {
  const actor = await requireUser();
  const query = querySchema.parse(Object.fromEntries(new URL(request.url).searchParams));
  return ok(await listKpis(actor, query));
});

export const POST = handle(async (request: Request) => {
  const actor = await requireUser();
  const body = createKpiSchema.parse(await request.json());
  return ok(await createKpi(actor, body), 201);
});
