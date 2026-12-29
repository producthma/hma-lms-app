import { updateCourseContentSchema } from "@/schemas/courses";
import { requireUser } from "@/server/auth/currentUser";
import { handle, ok } from "@/server/lib/response";
import { updateCourseContent } from "@/server/services/course.service";

type Context = { params: Promise<{ id: string; contentId: string }> };

export const PATCH = handle<Context>(async (request, context) => {
  const actor = await requireUser();
  const { id, contentId } = await context.params;
  const body = updateCourseContentSchema.parse(await request.json());
  return ok(await updateCourseContent(actor, id, contentId, body));
});
