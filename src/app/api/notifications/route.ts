import { requireUser } from "@/server/auth/currentUser";
import { handle, ok } from "@/server/lib/response";
import { listNotifications } from "@/server/services/notification.service";

export const GET = handle(async (request: Request) => {
  const actor = await requireUser();
  const unread = new URL(request.url).searchParams.get("unread") === "true";
  return ok(await listNotifications(actor, unread));
});
