import { prisma } from "@/server/lib/db";
import { latestCorrectionReasons } from "@/server/lib/scoreReasons";

export async function correctionReasonsForScores(scoreIds: string[]): Promise<Map<string, string>> {
  const ids = [...new Set(scoreIds.filter((id) => id.trim()))];
  if (ids.length === 0) {
    return new Map();
  }
  const rows = await prisma.auditLog.findMany({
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
