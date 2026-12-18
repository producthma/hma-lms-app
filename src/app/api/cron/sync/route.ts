import { AppError } from "@/server/lib/errors";
import { handle, ok } from "@/server/lib/response";
import { runSync } from "@/server/services/sheetSync/runSync";

export const POST = handle(async (request: Request) => {
  const secret = process.env.CRON_SECRET;
  const header = request.headers.get("authorization");
  if (!secret || header !== `Bearer ${secret}`) {
    throw new AppError("UNAUTHENTICATED", "Invalid cron secret");
  }
  const result = await runSync({ trigger: "SCHEDULE" });
  return ok(result);
});
