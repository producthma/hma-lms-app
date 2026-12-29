import { updateKpiSchema } from "@/schemas/kpis";
import { requireUser } from "@/server/auth/currentUser";
import { handle, ok } from "@/server/lib/response";
import { getKpi, updateKpi } from "@/server/services/kpi.service";

type Context = { params: Promise<{ id: string }> };

export const GET = handle<Context>(async (_request, context) => {
  const actor = await requireUser();
  const { id } = await context.params;
  return ok(await getKpi(actor, id));
});

export const PATCH = handle<Context>(async (request, context) => {
  const actor = await requireUser();
  const { id } = await context.params;
  const body = updateKpiSchema.parse(await request.json());
  return ok(await updateKpi(actor, id, body));
});
