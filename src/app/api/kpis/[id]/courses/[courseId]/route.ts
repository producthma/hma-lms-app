import { requireUser } from "@/server/auth/currentUser";
import { handle, ok } from "@/server/lib/response";
import { unlinkKpiCourse } from "@/server/services/kpi.service";

type Context = { params: Promise<{ id: string; courseId: string }> };

export const DELETE = handle<Context>(async (_request, context) => {
  const actor = await requireUser();
  const { id, courseId } = await context.params;
  return ok(await unlinkKpiCourse(actor, id, courseId));
});
