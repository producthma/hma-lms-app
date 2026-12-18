import { requireUser } from "@/server/auth/currentUser";
import { AppError } from "@/server/lib/errors";
import { prisma } from "@/server/lib/db";
import { createStorage } from "@/server/lib/storage";
import { canReadSubmission } from "@/server/lib/trainingRules";

type Context = { params: Promise<{ key: string[] }> };

export async function GET(request: Request, context: Context): Promise<Response> {
  try {
    const actor = await requireUser();
    const key = (await context.params).key.map(decodeURIComponent).join("/");
    const attempt = await prisma.assessmentAttempt.findFirst({
      where: { submissionFileKey: key },
      include: { assignment: { include: { user: { select: { id: true, managerId: true } } } } },
    });
    if (!attempt || !canReadSubmission(actor, attempt.assignment.user)) {
      return Response.json({ error: { code: "NOT_FOUND", message: "File not found" } }, { status: 404 });
    }
    const stored = await createStorage().get(key);
    if (!stored) {
      return Response.json({ error: { code: "NOT_FOUND", message: "File not found" } }, { status: 404 });
    }
    const range = request.headers.get("range");
    if (range?.startsWith("bytes=")) {
      const [startText, endText] = range.slice(6).split("-");
      const start = Number(startText);
      const end = endText ? Number(endText) : stored.body.length - 1;
      const slice = stored.body.subarray(start, end + 1);
      return new Response(new Uint8Array(slice), {
        status: 206,
        headers: {
          "Content-Type": stored.contentType,
          "Content-Range": `bytes ${start}-${end}/${stored.body.length}`,
          "Accept-Ranges": "bytes",
        },
      });
    }
    return new Response(new Uint8Array(stored.body), {
      headers: { "Content-Type": stored.contentType, "Accept-Ranges": "bytes" },
    });
  } catch (error) {
    if (error instanceof AppError) {
      return Response.json({ error: { code: error.code, message: error.message } }, { status: error.status });
    }
    throw error;
  }
}
