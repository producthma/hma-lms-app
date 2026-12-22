import { requireUser } from "@/server/auth/currentUser";
import { handle, ok } from "@/server/lib/response";
import { whatsNew } from "@/server/services/release.service";

export const GET = handle(async () => {
  const actor = await requireUser();
  return ok(await whatsNew(actor));
});
