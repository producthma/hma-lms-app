import { courseAssessmentSchema } from "@/schemas/courses";
import { requireUser } from "@/server/auth/currentUser";
import { handle, ok } from "@/server/lib/response";
import { saveCourseAssessment } from "@/server/services/course.service";

type Context = { params: Promise<{ id: string }> };

export const PATCH = handle<Context>(async (request, context) => {
  const actor = await requireUser();
  const { id } = await context.params;
  const body = courseAssessmentSchema.parse(await request.json());
  return ok(await saveCourseAssessment(actor, id, body));
});
