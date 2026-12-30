/** Shared helpers for KPI × person grids. Default rows are KPIs. */

export type GridOrientation = "kpis" | "people";

export function parseGridOrientation(value: string | null | undefined): GridOrientation | null {
  return value === "kpis" || value === "people" ? value : null;
}

export function gridOrientationStorageKey(gridId: string): string {
  return `hma.gridRows.${gridId}`;
}

export function readStoredGridOrientation(gridId: string): GridOrientation | null {
  try {
    return parseGridOrientation(window.localStorage.getItem(gridOrientationStorageKey(gridId)));
  } catch {
    return null;
  }
}

export function writeStoredGridOrientation(gridId: string, orientation: GridOrientation): void {
  try {
    window.localStorage.setItem(gridOrientationStorageKey(gridId), orientation);
  } catch {
    // Private mode and blocked storage should not break the grid.
  }
}

export function kpiMetaCaption(unit?: string, target?: number): string | null {
  if (target == null && !unit) {
    return null;
  }
  if (target == null) {
    return unit ?? null;
  }
  if (!unit) {
    return `target ${target}`;
  }
  if (unit === "%") {
    return `target ${target}%`;
  }
  return `target ${target} ${unit}`;
}

export function neighborCell(
  row: number,
  col: number,
  rowCount: number,
  colCount: number,
  key: string,
): { row: number; col: number } | null {
  if (rowCount <= 0 || colCount <= 0) {
    return null;
  }
  let nextRow = row;
  let nextCol = col;
  if (key === "ArrowRight") {
    nextCol += 1;
  } else if (key === "ArrowLeft") {
    nextCol -= 1;
  } else if (key === "ArrowDown") {
    nextRow += 1;
  } else if (key === "ArrowUp") {
    nextRow -= 1;
  } else {
    return null;
  }
  if (nextRow < 0 || nextCol < 0 || nextRow >= rowCount || nextCol >= colCount) {
    return null;
  }
  return { row: nextRow, col: nextCol };
}
