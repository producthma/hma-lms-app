import { describe, expect, it } from "vitest";

import {
  cycleHasEnded,
  getCycleBounds,
  getCycleKey,
  nextCycleKey,
  parseCycleKey,
  previousCycleKey,
} from "@/server/lib/cycles";

function sheetsSerial(isoDate: string): number {
  const [year, month, day] = isoDate.split("-").map(Number);
  return Math.round((Date.UTC(year, month - 1, day) - Date.UTC(1899, 11, 30)) / 86_400_000);
}

describe("cycle keys", () => {
  it("EC-K06 reads a monthly text key", () => {
    expect(parseCycleKey("2026-12", "MONTHLY")).toEqual({ ok: true, cycleKey: "2026-12" });
  });

  it("EC-K07 reads a quarterly text key", () => {
    expect(parseCycleKey("2026-q4", "QUARTERLY")).toEqual({ ok: true, cycleKey: "2026-Q4" });
  });

  it("EC-K08 rejects a key that does not match the frequency", () => {
    expect(parseCycleKey("2026-Q4", "MONTHLY").ok).toBe(false);
    expect(parseCycleKey("2026-12", "QUARTERLY").ok).toBe(false);
  });

  it("EC-K19 derives the key from a calendar date and a Sheets serial", () => {
    expect(parseCycleKey("2026-12-01", "MONTHLY")).toEqual({ ok: true, cycleKey: "2026-12" });
    expect(parseCycleKey(new Date("2026-12-15T12:00:00.000Z"), "QUARTERLY")).toEqual({
      ok: true,
      cycleKey: "2026-Q4",
    });
    expect(parseCycleKey(sheetsSerial("2026-12-01"), "MONTHLY")).toEqual({ ok: true, cycleKey: "2026-12" });
  });

  it("EC-K20 uses Asia/Kolkata so 00:30 IST is the new month", () => {
    const justAfterMidnight = new Date("2026-11-30T19:00:00.000Z");
    const justBeforeMidnight = new Date("2026-11-30T18:29:00.000Z");
    expect(getCycleKey(justAfterMidnight, "MONTHLY")).toBe("2026-12");
    expect(getCycleKey(justBeforeMidnight, "MONTHLY")).toBe("2026-11");
  });

  it("EC-K21 walks December into January and Q4 into Q1", () => {
    expect(previousCycleKey("2026-01")).toBe("2025-12");
    expect(nextCycleKey("2026-12")).toBe("2027-01");
    expect(previousCycleKey("2026-Q1")).toBe("2025-Q4");
    expect(nextCycleKey("2026-Q4")).toBe("2027-Q1");
  });

  it("EC-S12 treats a cycle as ended at the Kolkata start of the next period", () => {
    const bounds = getCycleBounds("2026-11");
    expect(bounds.cycleEnd.toISOString()).toBe("2026-11-30T18:30:00.000Z");
    expect(cycleHasEnded("2026-11", new Date("2026-11-30T18:29:00.000Z"))).toBe(false);
    expect(cycleHasEnded("2026-11", bounds.cycleEnd)).toBe(true);
  });
});
