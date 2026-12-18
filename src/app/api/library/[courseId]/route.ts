import { requireUser } from "@/server/auth/currentUser";
import { handle, ok } from "@/server/lib/response";
import { getLibraryCourse } from "@/server/services/library.service";

type Context = { params: Promise<{ courseId: string }> };

export const GET = handle<Context>(async (_request, context) => {
  const actor = await requireUser();
  const { courseId } = await context.params;
  return ok(await getLibraryCourse(actor, courseId));
});
