export type ScoreDirection = "HIGHER_IS_BETTER" | "LOWER_IS_BETTER";
export type ScoreStatus = "ON_TRACK" | "AT_RISK" | "CRITICAL";

export type ScoreResult =
  | { ok: true; achievementPct: number; status: ScoreStatus }
  | { ok: false; code: "INVALID_VALUE"; message: string };

export function scoreResult(input: {
  value: number;
  target: number;
  direction: ScoreDirection;
  thresholdPct: number;
}): ScoreResult {
  if (!(input.target > 0)) {
    return { ok: false, code: "INVALID_VALUE", message: "Target must be greater than 0." };
  }
  if (input.thresholdPct < 1 || input.thresholdPct > 99) {
    return { ok: false, code: "INVALID_VALUE", message: "Threshold must be from 1 to 99." };
  }
  if (input.value < 0 || !Number.isFinite(input.value)) {
    return { ok: false, code: "INVALID_VALUE", message: "Value must be zero or greater." };
  }

  const raw =
    input.direction === "HIGHER_IS_BETTER"
      ? (input.value / input.target) * 100
      : input.value <= 0
        ? 200
        : (input.target / input.value) * 100;
  const achievementPct = round2(clamp(raw, 0, 200));
  return { ok: true, achievementPct, status: statusFor(achievementPct, input.thresholdPct) };
}

export function statusFor(achievementPct: number, thresholdPct: number): ScoreStatus {
  if (achievementPct >= 100) {
    return "ON_TRACK";
  }
  if (achievementPct >= thresholdPct) {
    return "AT_RISK";
  }
  return "CRITICAL";
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}
