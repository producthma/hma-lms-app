import { requireUser } from "@/server/auth/currentUser";
import { AppError } from "@/server/lib/errors";
import { handle, ok } from "@/server/lib/response";
import { employeeDashboard } from "@/server/services/dashboard.service";

export const GET = handle(async () => {
  const actor = await requireUser();
  if (actor.role === "ADMIN") {
    throw new AppError("FORBIDDEN", "Admin accounts have no personal dashboard");
  }
  return ok(await employeeDashboard(actor));
});
