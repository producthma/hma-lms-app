import { requireUser } from "@/server/auth/currentUser";
import { handle, ok } from "@/server/lib/response";
import { getKpi } from "@/server/services/kpi.service";

type Context = { params: Promise<{ id: string }> };

export const GET = handle<Context>(async (_request, context) => {
  const actor = await requireUser();
  const { id } = await context.params;
  return ok(await getKpi(actor, id));
});
