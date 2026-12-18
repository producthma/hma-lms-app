import { describe, expect, it } from "vitest";

import { scoreResult } from "@/server/lib/scoring";

describe("KPI score formula", () => {
  it("EC-K01 scores higher-is-better and caps at 200", () => {
    expect(scoreResult({ value: 80, target: 100, direction: "HIGHER_IS_BETTER", thresholdPct: 80 })).toMatchObject({
      ok: true,
      achievementPct: 80,
      status: "AT_RISK",
    });
    expect(scoreResult({ value: 120, target: 100, direction: "HIGHER_IS_BETTER", thresholdPct: 80 })).toMatchObject({
      achievementPct: 120,
      status: "ON_TRACK",
    });
    expect(scoreResult({ value: 300, target: 100, direction: "HIGHER_IS_BETTER", thresholdPct: 80 })).toMatchObject({
      achievementPct: 200,
      status: "ON_TRACK",
    });
  });

  it("EC-K02 scores lower-is-better, including a zero result", () => {
    expect(scoreResult({ value: 5, target: 4, direction: "LOWER_IS_BETTER", thresholdPct: 80 })).toMatchObject({
      achievementPct: 80,
      status: "AT_RISK",
    });
    expect(scoreResult({ value: 0, target: 4, direction: "LOWER_IS_BETTER", thresholdPct: 80 })).toMatchObject({
      achievementPct: 200,
      status: "ON_TRACK",
    });
    expect(scoreResult({ value: 2, target: 4, direction: "LOWER_IS_BETTER", thresholdPct: 80 })).toMatchObject({
      achievementPct: 200,
      status: "ON_TRACK",
    });
  });

  it("EC-K03 marks 100 percent on track", () => {
    expect(scoreResult({ value: 100, target: 100, direction: "HIGHER_IS_BETTER", thresholdPct: 80 })).toMatchObject({
      status: "ON_TRACK",
    });
  });

  it("EC-K04 marks the threshold at risk", () => {
    expect(scoreResult({ value: 80, target: 100, direction: "HIGHER_IS_BETTER", thresholdPct: 80 })).toMatchObject({
      status: "AT_RISK",
    });
  });

  it("EC-K05 marks just below the threshold critical", () => {
    expect(scoreResult({ value: 79.99, target: 100, direction: "HIGHER_IS_BETTER", thresholdPct: 80 })).toMatchObject({
      status: "CRITICAL",
    });
  });

  it("EC-K18 rounds to two decimals before choosing the status", () => {
    const roundedUp = scoreResult({
      value: 7999.6,
      target: 10000,
      direction: "HIGHER_IS_BETTER",
      thresholdPct: 80,
    });
    const roundedDown = scoreResult({
      value: 7999.4,
      target: 10000,
      direction: "HIGHER_IS_BETTER",
      thresholdPct: 80,
    });
    expect(roundedUp).toMatchObject({ achievementPct: 80, status: "AT_RISK" });
    expect(roundedDown).toMatchObject({ achievementPct: 79.99, status: "CRITICAL" });
  });
});
