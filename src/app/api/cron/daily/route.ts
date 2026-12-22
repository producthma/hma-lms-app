import { AppError } from "@/server/lib/errors";
import { handle, ok } from "@/server/lib/response";
import { runDailyJob } from "@/server/services/dailyJob.service";

export const POST = handle(async (request: Request) => {
  const secret = process.env.CRON_SECRET;
  const header = request.headers.get("authorization");
  if (!secret || header !== `Bearer ${secret}`) {
    throw new AppError("UNAUTHENTICATED", "Invalid cron secret");
  }
  return ok(await runDailyJob());
});
