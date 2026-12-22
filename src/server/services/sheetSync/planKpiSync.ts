import { cycleHasEnded, parseCycleKey, type KpiFrequency } from "@/server/lib/cycles";
import { scoreResult, type ScoreDirection } from "@/server/lib/scoring";

import type { IssueSeverity, SheetGrid, SyncIssueDraft } from "./types";

export type KpiDirection = ScoreDirection;

export type DbKpi = {
  id: string;
  departmentName: string;
  name: string;
  direction: KpiDirection;
  frequency: KpiFrequency;
  target: number;
  thresholdPct: number;
  status: "ACTIVE" | "ARCHIVED";
  unit: string;
  scoreCount: number;
};

export type DbScore = {
  id: string;
  kpiId: string;
  userId: string;
  cycleKey: string;
  value: number;
  targetAtTime: number;
  thresholdAtTime: number;
  directionAtTime: KpiDirection;
};

export type DbEmployee = {
  id: string;
  email: string;
  departmentName: string | null;
  status: "ACTIVE" | "INACTIVE";
};

export type PlannedKpi = {
  existingId: string | null;
  departmentName: string;
  name: string;
  description: string | null;
  unit: string;
  direction: KpiDirection;
  frequency: KpiFrequency;
  target: number;
  thresholdPct: number;
  status: "ACTIVE" | "ARCHIVED";
  consecutiveCycles: number;
  deadlineDays: number;
  mandatory: boolean;
  weight: number | null;
};

export type PlannedScore = {
  existingId: string | null;
  kpiId: string | null;
  kpiKey: string;
  userId: string;
  userEmail: string;
  departmentName: string;
  cycleKey: string;
  value: number;
  note: string | null;
  targetAtTime: number;
  thresholdAtTime: number;
  directionAtTime: KpiDirection;
  achievementPct: number;
  status: "ON_TRACK" | "AT_RISK" | "CRITICAL";
  changed: boolean;
  notify: boolean;
  previousValue: number | null;
};

export type KpiSyncPlan = {
  issues: SyncIssueDraft[];
  kpis: PlannedKpi[];
  exclusions: { kpiKey: string; userEmail: string; reason: string | null }[];
  scores: PlannedScore[];
  summary: { KPIs: TabCounts; Actuals: TabCounts; KpiExclusions: TabCounts };
  autoAssign?: { created: number; skipped: { scoreId: string; courseId: string | null; reason: string }[] };
};

type TabCounts = { created: number; updated: number; unchanged: number; deactivated: number; errors: number };

const KPI_HEADERS = ["department", "kpiname", "unit", "direction", "target", "thresholdpct", "frequency", "status"];
const ACTUAL_HEADERS = ["employeeemail", "kpiname", "cyclekey", "value", "final"];

export function planKpiSync(input: {
  kpis?: SheetGrid;
  exclusions?: SheetGrid;
  actuals?: SheetGrid;
  dbKpis: DbKpi[];
  dbScores: DbScore[];
  employees: DbEmployee[];
  departmentNames?: string[];
  now: Date;
  timeZone?: string;
}): KpiSyncPlan {
  const issues: SyncIssueDraft[] = [];
  const kpiRows = readRows("KPIs", input.kpis, KPI_HEADERS, "kpiname", input.dbKpis.length > 0, issues);
  const actualRows = readRows("Actuals", input.actuals, ACTUAL_HEADERS, "employeeemail", input.dbScores.length > 0, issues);
  const exclusionRows = readRows("KpiExclusions", input.exclusions, ["employeeemail", "department", "kpiname"], "employeeemail", false, issues);

  const kpis = kpiRows ? buildKpis(kpiRows, input.dbKpis, input.departmentNames, issues) : [];
  const exclusions = exclusionRows ? buildExclusions(exclusionRows) : [];
  const scores = actualRows
    ? buildScores({
        rows: actualRows,
        kpis: kpiRows ? kpis : input.dbKpis.map(toPlanned),
        dbKpis: input.dbKpis,
        dbScores: input.dbScores,
        employees: input.employees,
        exclusions,
        now: input.now,
        timeZone: input.timeZone,
        issues,
      })
    : [];

  return {
    issues,
    kpis: kpiRows ? kpis : [],
    exclusions,
    scores,
    summary: {
      KPIs: counts("KPIs", issues, kpis.filter((kpi) => !kpi.existingId).length, kpis.filter((kpi) => kpi.existingId).length),
      Actuals: counts(
        "Actuals",
        issues,
        scores.filter((score) => !score.existingId).length,
        scores.filter((score) => score.changed).length,
        scores.filter((score) => score.existingId && !score.changed).length,
      ),
      KpiExclusions: counts("KpiExclusions", issues, exclusions.length, 0),
    },
  };
}

export function onScoreSynced(score: { id: string; userId: string; kpiId: string; status: string }): void {
  void score;
  // Phase 6: auto-assign and impact run here, inside the score transaction.
}

export function scoreNotifications(scores: PlannedScore[]): { userId: string; count: number }[] {
  const noticed = new Map<string, number>();
  for (const score of scores) {
    if ((!score.existingId || score.changed) && score.notify) {
      noticed.set(score.userId, (noticed.get(score.userId) ?? 0) + 1);
    }
  }
  return [...noticed].map(([userId, count]) => ({ userId, count }));
}

function buildKpis(
  rows: Row[],
  existing: DbKpi[],
  departmentNames: string[] | undefined,
  issues: SyncIssueDraft[],
): PlannedKpi[] {
  const seen = new Set<string>();
  const planned: PlannedKpi[] = [];
  for (const row of rows) {
    const departmentName = row.department ?? "";
    const name = row.kpiname ?? "";
    const key = kpiKey(departmentName, name);
    const direction = parseDirection(row.direction ?? "");
    const frequency = parseFrequency(row.frequency ?? "");
    const target = numberOrNull(row.target ?? "");
    const threshold = integerOrNull(row.thresholdpct ?? "");
    const status = (row.status ?? "").trim().toUpperCase();
    if (!departmentName || !name || !row.unit || !direction || !frequency || target === null || threshold === null || (status !== "ACTIVE" && status !== "ARCHIVED")) {
      issues.push(make("ERROR", "KPIs", rowNumber(row), key, "INVALID_VALUE", "KPI row is missing a required value or has an invalid enum."));
      continue;
    }
    if (departmentNames && !departmentNames.some((item) => item.toLowerCase() === departmentName.toLowerCase())) {
      issues.push(make("ERROR", "KPIs", rowNumber(row), key, "UNKNOWN_DEPARTMENT", `Unknown department ${departmentName}.`));
      continue;
    }
    if (!(target > 0) || threshold < 1 || threshold > 99) {
      issues.push(make("ERROR", "KPIs", rowNumber(row), key, "INVALID_VALUE", "Target must be greater than 0 and threshold must be from 1 to 99."));
      continue;
    }
    if (seen.has(key)) {
      issues.push(make("ERROR", "KPIs", rowNumber(row), key, "DUPLICATE_KEY", "Duplicate KPI in the department."));
      continue;
    }
    seen.add(key);
    const current = existing.find((kpi) => kpiKey(kpi.departmentName, kpi.name) === key);
    let lockedDirection = direction;
    let lockedFrequency = frequency;
    if (current && current.scoreCount > 0 && (current.direction !== direction || current.frequency !== frequency)) {
      lockedDirection = current.direction;
      lockedFrequency = current.frequency;
      issues.push(make("ERROR", "KPIs", rowNumber(row), key, "KPI_LOCKED_FIELD", "Direction and frequency cannot change after scores exist."));
    }
    planned.push({
      existingId: current?.id ?? null,
      departmentName,
      name,
      description: row.description || null,
      unit: row.unit,
      direction: lockedDirection,
      frequency: lockedFrequency,
      target,
      thresholdPct: threshold,
      status,
      consecutiveCycles: integerOrNull(row.consecutivecycles ?? "") ?? 1,
      deadlineDays: integerOrNull(row.deadlinedays ?? "") ?? 30,
      mandatory: (row.mandatory ?? "TRUE").trim().toUpperCase() !== "FALSE",
      weight: numberOrNull(row.weight ?? ""),
    });
  }
  for (const kpi of existing) {
    if (!seen.has(kpiKey(kpi.departmentName, kpi.name))) {
      issues.push(make("WARNING", "KPIs", null, kpi.name, "MISSING_FROM_SHEET", `${kpi.name} is not in the sheet and was left unchanged.`));
    }
  }
  return planned;
}

function buildExclusions(rows: Row[]) {
  return rows
    .filter((row) => row.employeeemail && row.department && row.kpiname)
    .map((row) => ({
      kpiKey: kpiKey(row.department ?? "", row.kpiname ?? ""),
      userEmail: (row.employeeemail ?? "").toLowerCase(),
      reason: row.reason || null,
    }));
}

function buildScores(input: {
  rows: Row[];
  kpis: PlannedKpi[];
  dbKpis: DbKpi[];
  dbScores: DbScore[];
  employees: DbEmployee[];
  exclusions: { kpiKey: string; userEmail: string }[];
  now: Date;
  timeZone?: string;
  issues: SyncIssueDraft[];
}): PlannedScore[] {
  const scores: PlannedScore[] = [];
  for (const row of input.rows) {
    const email = (row.employeeemail ?? "").toLowerCase();
    const employee = input.employees.find((item) => item.email === email);
    if (!employee) {
      input.issues.push(make("ERROR", "Actuals", rowNumber(row), email, "UNKNOWN_EMPLOYEE", "Employee was not found."));
      continue;
    }
    const departmentName = row.department || employee.departmentName || "";
    const key = kpiKey(departmentName, row.kpiname ?? "");
    const kpi = input.kpis.find((item) => kpiKey(item.departmentName, item.name) === key) ??
      input.dbKpis.map(toPlanned).find((item) => kpiKey(item.departmentName, item.name) === key);
    if (!kpi) {
      input.issues.push(make("ERROR", "Actuals", rowNumber(row), email, "UNKNOWN_KPI", "KPI was not found in that department."));
      continue;
    }
    if (kpi.status === "ARCHIVED") {
      input.issues.push(make("ERROR", "Actuals", rowNumber(row), email, "INVALID_VALUE", "KPI is archived."));
      continue;
    }
    if (input.exclusions.some((item) => item.kpiKey === key && item.userEmail === email)) {
      input.issues.push(make("ERROR", "Actuals", rowNumber(row), email, "INVALID_VALUE", "Employee is excluded from this KPI."));
      continue;
    }
    if ((row.value ?? "").trim() === "") {
      continue;
    }
    const value = numberOrNull(row.value ?? "");
    if (value === null || value < 0) {
      input.issues.push(make("ERROR", "Actuals", rowNumber(row), email, "INVALID_VALUE", "Value must be a number that is zero or greater."));
      continue;
    }
    const finalFlag = (row.final ?? "").trim().toUpperCase();
    const parsed = parseCycleKey(row.cyclekey ?? "", kpi.frequency, input.timeZone);
    if (!parsed.ok) {
      input.issues.push(make("ERROR", "Actuals", rowNumber(row), email, "CYCLE_FORMAT_MISMATCH", "Cycle key does not match the KPI frequency."));
      continue;
    }
    const dbKpi = input.dbKpis.find((item) => item.id === kpi.existingId);
    const existing = dbKpi
      ? input.dbScores.find((score) => score.kpiId === dbKpi.id && score.userId === employee.id && score.cycleKey === parsed.cycleKey)
      : undefined;
    if (finalFlag !== "TRUE") {
      input.issues.push(
        make(
          "WARNING",
          "Actuals",
          rowNumber(row),
          email,
          existing ? "FINAL_WITHDRAWN" : "NOT_FINAL",
          existing ? "Final was withdrawn. The stored score was left unchanged." : "Result is not final.",
        ),
      );
      continue;
    }
    if (!cycleHasEnded(parsed.cycleKey, input.now, input.timeZone)) {
      input.issues.push(make("WARNING", "Actuals", rowNumber(row), email, "CYCLE_NOT_ENDED", "Cycle has not ended."));
      continue;
    }
    const targetAtTime = existing?.targetAtTime ?? kpi.target;
    const thresholdAtTime = existing?.thresholdAtTime ?? kpi.thresholdPct;
    const directionAtTime = existing?.directionAtTime ?? kpi.direction;
    const scored = scoreResult({ value, target: targetAtTime, direction: directionAtTime, thresholdPct: thresholdAtTime });
    if (!scored.ok) {
      input.issues.push(make("ERROR", "Actuals", rowNumber(row), email, scored.code, scored.message));
      continue;
    }
    if (existing && existing.value === value) {
      scores.push({
        existingId: existing.id,
        kpiId: existing.kpiId,
        kpiKey: key,
        userId: employee.id,
        userEmail: email,
        departmentName,
        cycleKey: parsed.cycleKey,
        value,
        note: row.note || null,
        targetAtTime,
        thresholdAtTime,
        directionAtTime,
        achievementPct: scored.achievementPct,
        status: scored.status,
        changed: false,
        notify: false,
        previousValue: existing.value,
      });
      continue;
    }
    scores.push({
      existingId: existing?.id ?? null,
      kpiId: existing?.kpiId ?? kpi.existingId,
      kpiKey: key,
      userId: employee.id,
      userEmail: email,
      departmentName,
      cycleKey: parsed.cycleKey,
      value,
      note: row.note || null,
      targetAtTime,
      thresholdAtTime,
      directionAtTime,
      achievementPct: scored.achievementPct,
      status: scored.status,
      changed: Boolean(existing),
      notify: employee.status === "ACTIVE",
      previousValue: existing?.value ?? null,
    });
  }
  return scores;
}

function toPlanned(kpi: DbKpi): PlannedKpi {
  return {
    existingId: kpi.id,
    departmentName: kpi.departmentName,
    name: kpi.name,
    description: null,
    unit: kpi.unit,
    direction: kpi.direction,
    frequency: kpi.frequency,
    target: kpi.target,
    thresholdPct: kpi.thresholdPct,
    status: kpi.status,
    consecutiveCycles: 1,
    deadlineDays: 30,
    mandatory: true,
    weight: null,
  };
}

type Row = Record<string, string>;

function rowNumber(row: Row): number {
  return Number(row.__row);
}

function readRows(
  tab: string,
  grid: SheetGrid | undefined,
  required: string[],
  keyHeader: string,
  dbHasRows: boolean,
  issues: SyncIssueDraft[],
): Row[] | null {
  if (!grid || grid.length === 0) {
    if (dbHasRows) {
      issues.push(make("ERROR", tab, null, null, "SAFETY_STOP_EMPTY", `${tab} is missing or empty while records exist.`));
    }
    return null;
  }
  const headers = grid[0].map((cell) => cell.trim().toLowerCase());
  const missing = required.filter((header) => !headers.includes(header));
  if (missing.length > 0) {
    issues.push(make("ERROR", tab, 1, null, "TAB_HEADER_MISSING", `Missing header: ${missing.join(", ")}.`));
    return null;
  }
  const rows: Row[] = [];
  for (let index = 1; index < grid.length; index += 1) {
    const raw = grid[index] ?? [];
    if (raw.every((cell) => cell.trim() === "")) {
      continue;
    }
    const record: Record<string, string> = {};
    headers.forEach((header, column) => {
      if (header) {
        record[header] = (raw[column] ?? "").trim();
      }
    });
    if ((record[keyHeader] ?? "").startsWith("#")) {
      continue;
    }
    rows.push({ ...record, __row: String(index + 1) });
  }
  return rows;
}

function counts(tab: string, issues: SyncIssueDraft[], created: number, updated: number, unchanged = 0): TabCounts {
  return {
    created,
    updated,
    unchanged,
    deactivated: 0,
    errors: issues.filter((issue) => issue.tab === tab && issue.severity === "ERROR").length,
  };
}

function kpiKey(department: string, name: string): string {
  return `${department.trim().toLowerCase()}::${name.trim().toLowerCase()}`;
}

function parseDirection(value: string): KpiDirection | null {
  const normalized = value.trim().toUpperCase();
  return normalized === "HIGHER_IS_BETTER" || normalized === "LOWER_IS_BETTER" ? normalized : null;
}

function parseFrequency(value: string): KpiFrequency | null {
  const normalized = value.trim().toUpperCase();
  return normalized === "MONTHLY" || normalized === "QUARTERLY" ? normalized : null;
}

function numberOrNull(value: string): number | null {
  const trimmed = value.trim();
  if (!/^\d+(\.\d+)?$/.test(trimmed)) {
    return null;
  }
  return Number(trimmed);
}

function integerOrNull(value: string): number | null {
  const parsed = numberOrNull(value);
  return parsed === null ? null : Math.trunc(parsed);
}

function make(
  severity: IssueSeverity,
  tab: string,
  rowNumber: number | null,
  rowKey: string | null,
  code: string,
  message: string,
): SyncIssueDraft {
  return { severity, tab, rowNumber, rowKey, code, message };
}
