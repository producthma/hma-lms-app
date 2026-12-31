import { describe, expect, it } from "vitest";

import { openReasonBoxes, reasonPreview, reasonProgress, savedReason } from "@/server/lib/scoreReasons";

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
});
