import { requireUser } from "@/server/auth/currentUser";
import { handle, ok } from "@/server/lib/response";
import { overloadWarnings } from "@/server/services/assignment.service";

export const GET = handle(async () => {
  const actor = await requireUser();
  return ok(await overloadWarnings(actor));
});
