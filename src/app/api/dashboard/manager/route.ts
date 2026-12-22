import { requireUser } from "@/server/auth/currentUser";
import { handle, ok } from "@/server/lib/response";
import { managerDashboard } from "@/server/services/dashboard.service";

export const GET = handle(async (request: Request) => {
  const actor = await requireUser();
  const params = new URL(request.url).searchParams;
  return ok(await managerDashboard(actor, {
    departmentId: params.get("departmentId") ?? undefined,
    managerId: params.get("managerId") ?? undefined,
    from: params.get("from") ? new Date(params.get("from") as string) : undefined,
    to: params.get("to") ? new Date(params.get("to") as string) : undefined,
  }));
});
