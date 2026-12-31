import { scoreReasonSchema } from "@/schemas/results";
import { requireUser } from "@/server/auth/currentUser";
import { handle, ok } from "@/server/lib/response";
import { saveScoreReason } from "@/server/services/result.service";

export const POST = handle(async (request: Request) => {
  const actor = await requireUser();
  const body = scoreReasonSchema.parse(await request.json());
  return ok(await saveScoreReason(actor, body));
});
