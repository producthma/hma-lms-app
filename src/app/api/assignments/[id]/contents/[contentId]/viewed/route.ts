import { requireUser } from "@/server/auth/currentUser";
import { handle, ok } from "@/server/lib/response";
import { markViewed } from "@/server/services/enrollment.service";

type Context = { params: Promise<{ id: string; contentId: string }> };

export const POST = handle<Context>(async (_request, context) => {
  const actor = await requireUser();
  const { id, contentId } = await context.params;
  return ok(await markViewed(actor, id, contentId));
});
