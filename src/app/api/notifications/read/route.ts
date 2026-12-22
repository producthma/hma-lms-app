import { z } from "zod";

import { requireUser } from "@/server/auth/currentUser";
import { handle, ok } from "@/server/lib/response";
import { markNotificationsRead } from "@/server/services/notification.service";

const bodySchema = z.object({
  ids: z.array(z.string()).optional(),
  all: z.boolean().optional(),
});

export const POST = handle(async (request: Request) => {
  const actor = await requireUser();
  const body = bodySchema.parse(await request.json());
  return ok(await markNotificationsRead(actor, body));
});
