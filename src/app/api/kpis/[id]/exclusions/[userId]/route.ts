import { requireUser } from "@/server/auth/currentUser";
import { handle, ok } from "@/server/lib/response";
import { removeKpiExclusion } from "@/server/services/kpi.service";

type Context = { params: Promise<{ id: string; userId: string }> };

export const DELETE = handle<Context>(async (_request, context) => {
  const actor = await requireUser();
  const { id, userId } = await context.params;
  return ok(await removeKpiExclusion(actor, id, userId));
});
