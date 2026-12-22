import { requireUser } from "@/server/auth/currentUser";
import { handle, ok } from "@/server/lib/response";
import { listAuditLog } from "@/server/services/auditQuery.service";

export const GET = handle(async (request: Request) => {
  const actor = await requireUser();
  const params = new URL(request.url).searchParams;
  return ok(
    await listAuditLog(actor, {
      action: params.get("action") ?? undefined,
      entityType: params.get("entityType") ?? undefined,
      actorId: params.get("actorId") ?? undefined,
      from: params.get("from") ? new Date(params.get("from") as string) : undefined,
      to: params.get("to") ? new Date(params.get("to") as string) : undefined,
    }),
  );
});
