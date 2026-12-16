import { resetPasswordSchema } from "@/schemas/auth";
import { handle, ok } from "@/server/lib/response";
import { resetPassword } from "@/server/services/auth.service";

export const POST = handle(async (request: Request) => {
  const input = resetPasswordSchema.parse(await request.json());
  await resetPassword(input.token, input.password);
  return ok({ reset: true });
});
