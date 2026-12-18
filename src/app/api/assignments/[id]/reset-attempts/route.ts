import { requireUser } from "@/server/auth/currentUser";
import { handle, ok } from "@/server/lib/response";
import { resetAttempts } from "@/server/services/assignment.service";

type Context = { params: Promise<{ id: string }> };

export const POST = handle<Context>(async (_request, context) => {
  const actor = await requireUser();
  const { id } = await context.params;
  return ok(await resetAttempts(actor, id));
});
