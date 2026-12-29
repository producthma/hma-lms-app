import { kpiCourseLinkSchema } from "@/schemas/kpis";
import { requireUser } from "@/server/auth/currentUser";
import { handle, ok } from "@/server/lib/response";
import { linkKpiCourse } from "@/server/services/kpi.service";

type Context = { params: Promise<{ id: string }> };

export const POST = handle<Context>(async (request, context) => {
  const actor = await requireUser();
  const { id } = await context.params;
  const body = kpiCourseLinkSchema.parse(await request.json());
  return ok(await linkKpiCourse(actor, id, body), 201);
});
