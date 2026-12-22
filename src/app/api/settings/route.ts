import { requireUser } from "@/server/auth/currentUser";
import { handle, ok } from "@/server/lib/response";
import { listSettings } from "@/server/services/settings.service";

export const GET = handle(async () => {
  const actor = await requireUser();
  return ok(await listSettings(actor));
});
