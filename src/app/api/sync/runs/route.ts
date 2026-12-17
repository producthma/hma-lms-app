import { requireUser } from "@/server/auth/currentUser";
import { handle, ok } from "@/server/lib/response";
import { assertAdmin } from "@/server/policies/access";
import { listSyncRuns } from "@/server/services/sheetSync/syncQueries";

export const GET = handle(async () => {
  const actor = await requireUser();
  assertAdmin(actor);
  return ok(await listSyncRuns());
});
