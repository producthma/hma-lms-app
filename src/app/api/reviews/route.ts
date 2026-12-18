import { requireUser } from "@/server/auth/currentUser";
import { handle, ok } from "@/server/lib/response";
import { listReviews } from "@/server/services/attempt.service";

export const GET = handle(async () => {
  const actor = await requireUser();
  return ok(await listReviews(actor));
});
