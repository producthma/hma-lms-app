import { requireUser } from "@/server/auth/currentUser";
import { handle, ok } from "@/server/lib/response";
import { listDepartments } from "@/server/services/department.service";

export const GET = handle(async () => {
  const actor = await requireUser();
  return ok(await listDepartments(actor));
});
