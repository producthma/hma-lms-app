import { describe, expect, it } from "vitest";

import { parseBackfillArgs, planReasonBackfill } from "@/server/lib/backfillReasons";
import {
  latestCorrectionReasons,
  openReasonBoxes,
  reasonPreview,
  reasonProgress,
  resolvedScoreReason,
  savedReason,
} from "@/server/lib/scoreReasons";

describe("score reason boxes", () => {
  it("hides a box once a reason is saved and keeps boxes without a reason open", () => {
    const items = [
      { key: "a", reason: "Missed the weekly target" },
      { key: "b", reason: null },
      { key: "c", reason: "   " },
    ];
    expect(openReasonBoxes(items).map((item) => item.key)).toEqual(["b", "c"]);
    expect(savedReason("  Recounted  ")).toBe("Recounted");
    expect(savedReason("")).toBeNull();
  });

  it("updates the reasons-added counter and marks the set complete", () => {
    expect(reasonProgress([{ key: "a", reason: null }, { key: "b", reason: null }])).toMatchObject({
      saved: 0,
      total: 2,
      label: "0 of 2 reasons added",
      complete: false,
    });
    expect(reasonProgress([{ key: "a", reason: "Late data" }, { key: "b", reason: null }])).toMatchObject({
      saved: 1,
      total: 2,
      label: "1 of 2 reasons added",
      complete: false,
    });
    expect(reasonProgress([{ key: "a", reason: "Late data" }, { key: "b", reason: "Recounted" }])).toMatchObject({
      saved: 2,
      total: 2,
      label: "2 of 2 reasons added",
      complete: true,
    });
  });

  it("shortens a long reason for the Read more preview", () => {
    const long = "A".repeat(90);
    expect(reasonPreview("Short reason")).toEqual({ text: "Short reason", truncated: false });
    expect(reasonPreview(long).truncated).toBe(true);
    expect(reasonPreview(long).text.endsWith("…")).toBe(true);
  });

  it("counts an old correction reason and prefers the score note when both exist", () => {
    expect(resolvedScoreReason(null, "Recounted calls")).toBe("Recounted calls");
    expect(resolvedScoreReason("Missed the weekly target", null)).toBe("Missed the weekly target");
    expect(resolvedScoreReason("Saved on the score", "Older correction")).toBe("Saved on the score");
    expect(resolvedScoreReason("  ", "  ")).toBeNull();
    const latest = latestCorrectionReasons([
      { entityId: "score-1", reason: "First correction", createdAt: new Date("2026-12-01T00:00:00Z") },
      { entityId: "score-1", reason: "Latest correction", createdAt: new Date("2026-12-20T00:00:00Z") },
    ]);
    expect(latest.get("score-1")).toBe("Latest correction");
  });

  it("plans a backfill that copies old reasons and never overwrites a saved note", () => {
    expect(parseBackfillArgs([])).toEqual({ apply: false });
    expect(parseBackfillArgs(["--apply"])).toEqual({ apply: true });
    const plan = planReasonBackfill(
      [
        { id: "old", note: null },
        { id: "kept", note: "Already on the score" },
        { id: "blank", note: "  " },
        { id: "none", note: null },
      ],
      [
        { entityId: "old", reason: "Recounted", createdAt: new Date("2026-12-10T00:00:00Z") },
        { entityId: "kept", reason: "Should not replace", createdAt: new Date("2026-12-10T00:00:00Z") },
        { entityId: "blank", reason: "Filled from correction", createdAt: new Date("2026-12-10T00:00:00Z") },
      ],
    );
    expect(plan.copy).toEqual([
      { scoreId: "old", reason: "Recounted" },
      { scoreId: "blank", reason: "Filled from correction" },
    ]);
    expect(plan.skippedHasNote).toBe(1);
    expect(plan.skippedNoCorrection).toBe(1);
  });
});

