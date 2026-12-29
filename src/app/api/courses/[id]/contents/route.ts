import { courseContentSchema } from "@/schemas/courses";
import { requireUser } from "@/server/auth/currentUser";
import { handle, ok } from "@/server/lib/response";
import { addCourseContent } from "@/server/services/course.service";

type Context = { params: Promise<{ id: string }> };

export const POST = handle<Context>(async (request, context) => {
  const actor = await requireUser();
  const { id } = await context.params;
  const body = courseContentSchema.parse(await request.json());
  return ok(await addCourseContent(actor, id, body), 201);
});
