import { listUsersSchema } from "@/schemas/users";
import { requireUser } from "@/server/auth/currentUser";
import { handle, ok } from "@/server/lib/response";
import { listUsers } from "@/server/services/user.service";

export const GET = handle(async (request: Request) => {
  const actor = await requireUser();
  const params = Object.fromEntries(new URL(request.url).searchParams);
  const query = listUsersSchema.parse(params);
  const result = await listUsers(actor, query);
  return ok(
    { users: result.users, pendingWelcomeCount: result.pendingWelcomeCount },
    200,
    result.meta,
  );
});
