import { z } from "zod";

import { requireUser } from "@/server/auth/currentUser";
import { handle, ok } from "@/server/lib/response";
import { swapCourse } from "@/server/services/assignment.service";

const bodySchema = z.object({ newCourseId: z.string().min(1), reason: z.string().optional() });
type Context = { params: Promise<{ id: string }> };

export const POST = handle<Context>(async (request, context) => {
  const actor = await requireUser();
  const { id } = await context.params;
  const body = bodySchema.parse(await request.json());
  return ok(await swapCourse(actor, id, body.newCourseId, body.reason));
});
