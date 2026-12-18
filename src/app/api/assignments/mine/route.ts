import { requireUser } from "@/server/auth/currentUser";
import { handle, ok } from "@/server/lib/response";
import { listAssignments } from "@/server/services/assignment.service";

export const GET = handle(async () => {
  const actor = await requireUser();
  return ok(await listAssignments(actor, { mine: true }));
});
