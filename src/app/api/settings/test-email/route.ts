import { testEmailSchema } from "@/schemas/settings";
import { requireUser } from "@/server/auth/currentUser";
import { handle, ok } from "@/server/lib/response";
import { sendTestEmail } from "@/server/services/emailTest.service";

export const POST = handle(async (request: Request) => {
  const actor = await requireUser();
  const input = testEmailSchema.parse(await request.json());
  return ok(await sendTestEmail(actor, input));
});
