import { latestCorrectionReasons, savedReason } from "@/server/lib/scoreReasons";

export type BackfillScore = {
  id: string;
  note: string | null;
};

export type BackfillAudit = {
  entityId: string;
  reason: string | null;
  createdAt: Date;
};

export type BackfillCopy = {
  scoreId: string;
  reason: string;
};

export function parseBackfillArgs(argv: string[]): { apply: boolean } {
  return { apply: argv.includes("--apply") };
}

export function planReasonBackfill(
  scores: BackfillScore[],
  audits: BackfillAudit[],
): {
  copy: BackfillCopy[];
  skippedHasNote: number;
  skippedNoCorrection: number;
} {
  const correctionReasons = latestCorrectionReasons(audits);
  const copy: BackfillCopy[] = [];
  let skippedHasNote = 0;
  let skippedNoCorrection = 0;
  for (const score of scores) {
    if (savedReason(score.note)) {
      skippedHasNote += 1;
      continue;
    }
    const reason = savedReason(correctionReasons.get(score.id));
    if (!reason) {
      skippedNoCorrection += 1;
      continue;
    }
    copy.push({ scoreId: score.id, reason });
  }
  return { copy, skippedHasNote, skippedNoCorrection };
}
