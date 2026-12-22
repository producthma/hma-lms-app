import { requireUser } from "@/server/auth/currentUser";
import { handle, ok } from "@/server/lib/response";
import { employeeDashboard } from "@/server/services/dashboard.service";

type Context = { params: Promise<{ userId: string }> };

export const GET = handle<Context>(async (_request, context) => {
  const actor = await requireUser();
  const { userId } = await context.params;
  return ok(await employeeDashboard(actor, userId));
});
