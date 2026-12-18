import { requireUser } from "@/server/auth/currentUser";
import { handle, ok } from "@/server/lib/response";
import { submitAttempt } from "@/server/services/attempt.service";

type Context = { params: Promise<{ id: string }> };

export const POST = handle<Context>(async (request, context) => {
  const actor = await requireUser();
  const { id } = await context.params;
  const type = request.headers.get("content-type") ?? "";
  if (type.includes("multipart/form-data")) {
    const form = await request.formData();
    const text = form.get("text");
    const file = form.get("file");
    const upload = file instanceof File && file.size > 0
      ? { name: file.name, type: file.type, bytes: Buffer.from(await file.arrayBuffer()) }
      : undefined;
    return ok(await submitAttempt(actor, id, { text: typeof text === "string" ? text : undefined, file: upload }));
  }
  const body = (await request.json()) as { answers?: Record<string, string> };
  return ok(await submitAttempt(actor, id, { answers: body.answers }));
});
