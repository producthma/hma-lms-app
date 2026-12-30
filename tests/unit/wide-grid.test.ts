import { describe, expect, it } from "vitest";

import {
  gridOrientationStorageKey,
  kpiMetaCaption,
  neighborCell,
  parseGridOrientation,
} from "@/lib/wide-grid";

describe("wide grid helpers", () => {
  it("defaults orientation parsing to kpis or people only", () => {
    expect(parseGridOrientation("kpis")).toBe("kpis");
    expect(parseGridOrientation("people")).toBe("people");
    expect(parseGridOrientation("table")).toBeNull();
  });

  it("stores the row choice under a grid-specific key", () => {
    expect(gridOrientationStorageKey("team-heatmap")).toBe("hma.gridRows.team-heatmap");
  });

  it("shows the KPI unit and target in smaller caption text", () => {
    expect(kpiMetaCaption("%", 95)).toBe("target 95%");
    expect(kpiMetaCaption("AED", 5000)).toBe("target 5000 AED");
    expect(kpiMetaCaption("count", 5)).toBe("target 5 count");
  });

  it("moves between result inputs with arrow keys", () => {
    expect(neighborCell(0, 0, 3, 2, "ArrowRight")).toEqual({ row: 0, col: 1 });
    expect(neighborCell(0, 1, 3, 2, "ArrowDown")).toEqual({ row: 1, col: 1 });
    expect(neighborCell(0, 0, 3, 2, "ArrowLeft")).toBeNull();
    expect(neighborCell(2, 1, 3, 2, "ArrowDown")).toBeNull();
  });
});
