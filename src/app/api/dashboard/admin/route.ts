import { requireUser } from "@/server/auth/currentUser";
import { handle, ok } from "@/server/lib/response";
import { adminDashboard } from "@/server/services/dashboard.service";

export const GET = handle(async (request: Request) => {
  const actor = await requireUser();
  const params = new URL(request.url).searchParams;
  const data = await adminDashboard(actor, {
    departmentId: params.get("departmentId") ?? undefined,
    managerId: params.get("managerId") ?? undefined,
    from: params.get("from") ? new Date(params.get("from") as string) : undefined,
    to: params.get("to") ? new Date(params.get("to") as string) : undefined,
  });
  if (params.get("format") === "csv") {
    const lines = ["kind,employee,course,status", ...data.overdue.map((row) => `overdue,${row.employee},${row.course},${row.status}`), ...data.failed.map((row) => `failed,${row.employee},${row.course},${row.status}`)];
    return new Response(lines.join("\n"), { headers: { "content-type": "text/csv" } });
  }
  return ok(data);
});
