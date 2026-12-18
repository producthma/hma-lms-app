import { z } from "zod";

import { requireUser } from "@/server/auth/currentUser";
import { handle, ok } from "@/server/lib/response";
import { listLibrary } from "@/server/services/library.service";

const querySchema = z.object({
  q: z.string().optional(),
  category: z.string().optional(),
  skill: z.string().optional(),
  format: z.enum(["VIDEO", "DOCUMENT", "LINK"]).optional(),
  durationMax: z.coerce.number().optional(),
  kpiId: z.string().optional(),
  departmentId: z.string().optional(),
  sort: z.enum(["title", "newest", "duration"]).optional(),
});

export const GET = handle(async (request: Request) => {
  const actor = await requireUser();
  const query = querySchema.parse(Object.fromEntries(new URL(request.url).searchParams));
  return ok(await listLibrary(actor, query));
});
