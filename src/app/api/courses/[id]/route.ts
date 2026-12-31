import { deleteCourseSchema, updateCourseSchema } from "@/schemas/courses";
import { requireUser } from "@/server/auth/currentUser";
import { handle, ok } from "@/server/lib/response";
import { getCatalogueCourse } from "@/server/services/catalogue.service";
import { deleteCourse, getEditableCourse, updateCourse } from "@/server/services/course.service";

type Context = { params: Promise<{ id: string }> };

export const GET = handle<Context>(async (_request, context) => {
  const actor = await requireUser();
  const { id } = await context.params;
  if (actor.role === "ADMIN" || actor.role === "MANAGER") {
    return ok(await getEditableCourse(actor, id));
  }
  return ok(await getCatalogueCourse(actor, id));
});

export const PATCH = handle<Context>(async (request, context) => {
  const actor = await requireUser();
  const { id } = await context.params;
  const body = updateCourseSchema.parse(await request.json());
  return ok(await updateCourse(actor, id, body));
});

export const DELETE = handle<Context>(async (request, context) => {
  const actor = await requireUser();
  const { id } = await context.params;
  const body = deleteCourseSchema.parse(await request.json().catch(() => ({})));
  return ok(await deleteCourse(actor, id, body));
});
