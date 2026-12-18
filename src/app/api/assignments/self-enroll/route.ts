import { z } from "zod";

import { requireUser } from "@/server/auth/currentUser";
import { handle, ok } from "@/server/lib/response";
import { selfEnroll } from "@/server/services/enrollment.service";

const bodySchema = z.object({ courseId: z.string().min(1) });

export const POST = handle(async (request: Request) => {
  const actor = await requireUser();
  const body = bodySchema.parse(await request.json());
  return ok(await selfEnroll(actor, body.courseId), 201);
});
