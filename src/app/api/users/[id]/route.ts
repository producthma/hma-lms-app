import { updateUserSchema } from "@/schemas/users";
import { requireUser } from "@/server/auth/currentUser";
import { handle, ok } from "@/server/lib/response";
import { getUser, updateUser } from "@/server/services/user.service";

type Context = { params: Promise<{ id: string }> };

export const GET = handle<Context>(async (_request, context) => {
  const actor = await requireUser();
  const { id } = await context.params;
  return ok(await getUser(actor, id));
});

export const PATCH = handle<Context>(async (request, context) => {
  const actor = await requireUser();
  const { id } = await context.params;
  const body = updateUserSchema.parse(await request.json());
  return ok(await updateUser(actor, id, body));
});
