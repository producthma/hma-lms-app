import { resultGridSchema } from "@/schemas/results";
import { requireUser } from "@/server/auth/currentUser";
import { handle, ok } from "@/server/lib/response";
import { saveResultGrid } from "@/server/services/result.service";

export const POST = handle(async (request: Request) => {
  const actor = await requireUser();
  const body = resultGridSchema.parse(await request.json());
  return ok(await saveResultGrid(actor, body));
});
