import { requireUser } from "@/server/auth/currentUser";
import { handle, ok } from "@/server/lib/response";
import { markVersionSeen } from "@/server/services/release.service";

export const POST = handle(async () => {
  const actor = await requireUser();
  return ok(await markVersionSeen(actor));
});
