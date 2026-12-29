import { z } from "zod";

import { createCourseSchema } from "@/schemas/courses";
import { requireUser } from "@/server/auth/currentUser";
import { handle, ok } from "@/server/lib/response";
import { listCatalogue } from "@/server/services/catalogue.service";
import { createCourse } from "@/server/services/course.service";

const querySchema = z.object({
  status: z.enum(["DRAFT", "PUBLISHED", "ARCHIVED"]).optional(),
});

export const GET = handle(async (request: Request) => {
  const actor = await requireUser();
  const query = querySchema.parse(Object.fromEntries(new URL(request.url).searchParams));
  return ok(await listCatalogue(actor, query.status));
});

export const POST = handle(async (request: Request) => {
  const actor = await requireUser();
  const body = createCourseSchema.parse(await request.json());
  return ok(await createCourse(actor, body), 201);
});
