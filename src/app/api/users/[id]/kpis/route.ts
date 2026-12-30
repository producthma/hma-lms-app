import { personKpiAssignSchema } from "@/schemas/personKpis";
import { requireUser } from "@/server/auth/currentUser";
import { handle, ok } from "@/server/lib/response";
import { assignPersonKpi, getPersonKpiBoard } from "@/server/services/personKpi.service";

type Context = { params: Promise<{ id: string }> };

export const GET = handle<Context>(async (_request, context) => {
  const actor = await requireUser();
  const { id } = await context.params;
  return ok(await getPersonKpiBoard(actor, id));
});

export const POST = handle<Context>(async (request, context) => {
  const actor = await requireUser();
  const { id } = await context.params;
  const body = personKpiAssignSchema.parse(await request.json());
  return ok(await assignPersonKpi(actor, id, body), 201);
});
