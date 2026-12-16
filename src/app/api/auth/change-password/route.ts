import { changePasswordSchema } from "@/schemas/auth";
import { requireUser } from "@/server/auth/currentUser";
import { handle, ok } from "@/server/lib/response";
import { changePassword } from "@/server/services/auth.service";

export const POST = handle(async (request: Request) => {
  const actor = await requireUser();
  const input = changePasswordSchema.parse(await request.json());
  await changePassword(actor, input.currentPassword, input.newPassword);
  return ok({ changed: true });
});
