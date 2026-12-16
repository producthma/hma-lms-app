import { forgotPasswordSchema } from "@/schemas/auth";
import { handle, ok } from "@/server/lib/response";
import { requestPasswordReset } from "@/server/services/auth.service";

export const POST = handle(async (request: Request) => {
  const input = forgotPasswordSchema.parse(await request.json());
  await requestPasswordReset(input.email);
  return ok({ sent: true });
});
