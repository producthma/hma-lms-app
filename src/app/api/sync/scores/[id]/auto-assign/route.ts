import { requireUser } from "@/server/auth/currentUser";
import { prisma } from "@/server/lib/db";
import { AppError } from "@/server/lib/errors";
import { handle, ok } from "@/server/lib/response";
import { assertAdmin } from "@/server/policies/access";
import { runAutoAssign } from "@/server/services/autoAssign.service";
import { recomputeImpact } from "@/server/services/impact.service";
import { deliverEmail } from "@/server/services/notification.service";

type Context = { params: Promise<{ id: string }> };

export const POST = handle<Context>(async (_request, context) => {
  const actor = await requireUser();
  assertAdmin(actor);
  const { id } = await context.params;
  const score = await prisma.kpiScore.findUnique({ where: { id }, select: { id: true, userId: true, kpiId: true } });
  if (!score) {
    throw new AppError("NOT_FOUND", "Score not found");
  }
  const result = await prisma.$transaction(async (tx) => {
    const assigned = await runAutoAssign(tx, score.id, { now: new Date(), syncRunId: "manual" });
    await recomputeImpact(tx, score.userId, score.kpiId);
    return assigned;
  });
  for (const email of result.emails) {
    await deliverEmail(email.id, email.mandatory);
  }
  return ok(result);
});
