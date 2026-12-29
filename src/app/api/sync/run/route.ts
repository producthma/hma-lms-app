import { requireUser } from "@/server/auth/currentUser";
import { AppError } from "@/server/lib/errors";
import { handle } from "@/server/lib/response";
import { assertAdmin } from "@/server/policies/access";

export const POST = handle(async () => {
  const actor = await requireUser();
  assertAdmin(actor);
  throw new AppError("BUSINESS_RULE", "Sheet sync no longer applies.", {
    code: "SYNC_STOPPED",
  });
});
