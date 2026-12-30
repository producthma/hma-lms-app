import { kpiPersonalTargetsBulkSchema } from "@/schemas/personKpis";
import { requireUser } from "@/server/auth/currentUser";
import { handle, ok } from "@/server/lib/response";
import { bulkUpdateKpiPersonalTargets } from "@/server/services/personKpi.service";

type Context = { params: Promise<{ id: string }> };

export const PATCH = handle<Context>(async (request, context) => {
  const actor = await requireUser();
  const { id } = await context.params;
  const body = kpiPersonalTargetsBulkSchema.parse(await request.json());
  return ok(await bulkUpdateKpiPersonalTargets(actor, id, body.personalTarget));
});
