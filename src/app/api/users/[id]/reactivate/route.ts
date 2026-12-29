import { requireUser } from "@/server/auth/currentUser";
import { handle, ok } from "@/server/lib/response";
import { reactivateUser } from "@/server/services/user.service";

type Context = { params: Promise<{ id: string }> };

export const POST = handle<Context>(async (_request, context) => {
  const actor = await requireUser();
  const { id } = await context.params;
  return ok(await reactivateUser(actor, id));
});
