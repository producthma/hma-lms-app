export type ImpactScore = {
  id: string;
  cycleStart: Date;
  cycleEnd: Date;
  achievementPct: number;
};

export type ImpactSlots = {
  after1ScoreId: string | null;
  after1AchievementPct: number | null;
  after2ScoreId: string | null;
  after2AchievementPct: number | null;
};

export function fillImpactSlots(completedAt: Date, scores: ImpactScore[]): ImpactSlots {
  const containing = scores.find((score) => score.cycleStart.getTime() <= completedAt.getTime() && completedAt.getTime() < score.cycleEnd.getTime());
  const boundary = containing?.cycleEnd ?? completedAt;
  const later = scores
    .filter((score) => score.cycleStart.getTime() >= boundary.getTime())
    .sort((left, right) => left.cycleStart.getTime() - right.cycleStart.getTime());
  return {
    after1ScoreId: later[0]?.id ?? null,
    after1AchievementPct: later[0]?.achievementPct ?? null,
    after2ScoreId: later[1]?.id ?? null,
    after2AchievementPct: later[1]?.achievementPct ?? null,
  };
}

export function impactDelta(baselinePct: number, afterPct: number | null): number | null {
  if (afterPct == null) {
    return null;
  }
  return Math.round((afterPct - baselinePct) * 100) / 100;
}

export function aggregateImpact(deltas: Array<number | null>): { average: number | null; n: number; label: string } {
  const filled = deltas.filter((delta): delta is number => delta != null);
  const n = filled.length;
  const average = n === 0 ? null : Math.round((filled.reduce((sum, delta) => sum + delta, 0) / n) * 100) / 100;
  return { average, n, label: `n = ${n}` };
}

export function overlapNote(count: number): string | null {
  if (count <= 1) {
    return null;
  }
  return `movement shared with ${count - 1} other course${count - 1 === 1 ? "" : "s"}`;
}
