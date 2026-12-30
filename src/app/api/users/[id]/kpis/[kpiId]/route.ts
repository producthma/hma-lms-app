import { personKpiTargetSchema } from "@/schemas/personKpis";
import { requireUser } from "@/server/auth/currentUser";
import { handle, ok } from "@/server/lib/response";
import { endPersonKpi, updatePersonKpiTarget } from "@/server/services/personKpi.service";

type Context = { params: Promise<{ id: string; kpiId: string }> };

export const PATCH = handle<Context>(async (request, context) => {
  const actor = await requireUser();
  const { id, kpiId } = await context.params;
  const body = personKpiTargetSchema.parse(await request.json());
  return ok(await updatePersonKpiTarget(actor, id, kpiId, body.personalTarget));
});

export const DELETE = handle<Context>(async (_request, context) => {
  const actor = await requireUser();
  const { id, kpiId } = await context.params;
  return ok(await endPersonKpi(actor, id, kpiId));
});
