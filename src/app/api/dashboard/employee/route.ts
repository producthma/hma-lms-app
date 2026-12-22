import { requireUser } from "@/server/auth/currentUser";
import { handle, ok } from "@/server/lib/response";
import { employeeDashboard } from "@/server/services/dashboard.service";

export const GET = handle(async () => {
  const actor = await requireUser();
  return ok(await employeeDashboard(actor));
});
