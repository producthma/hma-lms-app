import { updateCourseQuestionSchema } from "@/schemas/courses";
import { requireUser } from "@/server/auth/currentUser";
import { handle, ok } from "@/server/lib/response";
import { updateCourseQuestion } from "@/server/services/course.service";

type Context = { params: Promise<{ id: string; questionId: string }> };

export const PATCH = handle<Context>(async (request, context) => {
  const actor = await requireUser();
  const { id, questionId } = await context.params;
  const body = updateCourseQuestionSchema.parse(await request.json());
  return ok(await updateCourseQuestion(actor, id, questionId, body));
});
