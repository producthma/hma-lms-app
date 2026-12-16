import { updateMeSchema } from "@/schemas/auth";
import { requireUser } from "@/server/auth/currentUser";
import { handle, ok } from "@/server/lib/response";
import { getMe, updateMe } from "@/server/services/user.service";

export const GET = handle(async () => {
  const actor = await requireUser();
  return ok(await getMe(actor));
});

export const PATCH = handle(async (request: Request) => {
  const actor = await requireUser();
  const input = updateMeSchema.parse(await request.json());
  return ok(await updateMe(actor, input));
});
