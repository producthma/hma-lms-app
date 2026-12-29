import { updateDepartmentSchema } from "@/schemas/departments";
import { requireUser } from "@/server/auth/currentUser";
import { handle, ok } from "@/server/lib/response";
import { updateDepartment } from "@/server/services/department.service";

type Context = { params: Promise<{ id: string }> };

export const PATCH = handle<Context>(async (request, context) => {
  const actor = await requireUser();
  const { id } = await context.params;
  const body = updateDepartmentSchema.parse(await request.json());
  return ok(await updateDepartment(actor, id, body));
});
