import { sendWelcomeSchema } from "@/schemas/users";
import { requireUser } from "@/server/auth/currentUser";
import { handle, ok } from "@/server/lib/response";
import { sendWelcomeEmails } from "@/server/services/auth.service";

export const POST = handle(async (request: Request) => {
  const actor = await requireUser();
  const json: unknown = await request.json().catch(() => ({}));
  const input = sendWelcomeSchema.parse(json);
  return ok(await sendWelcomeEmails(actor, input.userIds));
});
