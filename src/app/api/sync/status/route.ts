import { requireUser } from "@/server/auth/currentUser";
import { handle, ok } from "@/server/lib/response";
import { getSyncStatus } from "@/server/services/sheetSync/syncQueries";

export const GET = handle(async () => {
  const actor = await requireUser();
  return ok(await getSyncStatus(actor));
});