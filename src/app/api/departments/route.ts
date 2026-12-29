import { createDepartmentSchema } from "@/schemas/departments";
import { requireUser } from "@/server/auth/currentUser";
import { handle, ok } from "@/server/lib/response";
import { createDepartment, listDepartments } from "@/server/services/department.service";

export const GET = handle(async () => {
  const actor = await requireUser();
  return ok(await listDepartments(actor));
});

export const POST = handle(async (request: Request) => {
  const actor = await requireUser();
  const body = createDepartmentSchema.parse(await request.json());
  return ok(await createDepartment(actor, body), 201);
});
