import { requireUser } from "@/server/auth/currentUser";
import { handle, ok } from "@/server/lib/response";
import { resendWelcome } from "@/server/services/auth.service";

type Context = { params: Promise<{ id: string }> };

export const POST = handle<Context>(async (_request, context) => {
  const actor = await requireUser();
  const { id } = await context.params;
  await resendWelcome(actor, id);
  return ok({ sent: true });
});
