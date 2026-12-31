import type { Prisma } from "@prisma/client";

import { prisma } from "@/server/lib/db";
import { latestCorrectionReasons } from "@/server/lib/scoreReasons";

type Reader = Prisma.TransactionClient | typeof prisma;

export async function correctionReasonsForScores(
  scoreIds: string[],
  db: Reader = prisma,
): Promise<Map<string, string>> {
  const ids = [...new Set(scoreIds.filter((id) => id.trim()))];
  if (ids.length === 0) {
    return new Map();
  }
  const rows = await db.auditLog.findMany({
    where: {
      entityType: "KpiScore",
      action: "SCORE_CORRECTED",
      entityId: { in: ids },
    },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    select: { entityId: true, reason: true, createdAt: true },
  });
  return latestCorrectionReasons(rows);
}
