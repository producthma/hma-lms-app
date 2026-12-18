export const DEFAULT_TIMEZONE = "Asia/Kolkata";

export type KpiFrequency = "MONTHLY" | "QUARTERLY";

export type ParsedCycle =
  | { ok: true; cycleKey: string }
  | { ok: false; code: "CYCLE_FORMAT_MISMATCH" };

const MONTHLY = /^(\d{4})-(\d{2})$/;
const QUARTERLY = /^(\d{4})-Q([1-4])$/i;
const DATE_ONLY = /^(\d{4})-(\d{2})-(\d{2})$/;

export function parseCycleKey(
  raw: unknown,
  frequency: KpiFrequency,
  timeZone = DEFAULT_TIMEZONE,
): ParsedCycle {
  const fromText = textKey(raw);
  if (fromText) {
    return matchesFrequency(fromText, frequency)
      ? { ok: true, cycleKey: fromText }
      : { ok: false, code: "CYCLE_FORMAT_MISMATCH" };
  }

  const calendar = calendarDate(raw, timeZone);
  if (!calendar) {
    return { ok: false, code: "CYCLE_FORMAT_MISMATCH" };
  }
  const cycleKey =
    frequency === "MONTHLY"
      ? monthlyKey(calendar.year, calendar.month)
      : quarterlyKey(calendar.year, calendar.month);
  return { ok: true, cycleKey };
}

export function getCycleKey(
  date: Date,
  frequency: KpiFrequency,
  timeZone = DEFAULT_TIMEZONE,
): string {
  const parts = zonedParts(date, timeZone);
  return frequency === "MONTHLY"
    ? monthlyKey(parts.year, parts.month)
    : quarterlyKey(parts.year, parts.month);
}

export function getCycleBounds(cycleKey: string, timeZone = DEFAULT_TIMEZONE): {
  cycleStart: Date;
  cycleEnd: Date;
} {
  const month = MONTHLY.exec(cycleKey);
  if (month) {
    const year = Number(month[1]);
    const monthNumber = Number(month[2]);
    if (monthNumber < 1 || monthNumber > 12) {
      throw new Error(`Invalid cycle key ${cycleKey}`);
    }
    return {
      cycleStart: zonedTimeToUtc(year, monthNumber, 1, 0, 0, timeZone),
      cycleEnd: zonedTimeToUtc(year, monthNumber + 1, 1, 0, 0, timeZone),
    };
  }
  const quarter = QUARTERLY.exec(cycleKey);
  if (quarter) {
    const year = Number(quarter[1]);
    const quarterNumber = Number(quarter[2]);
    const startMonth = (quarterNumber - 1) * 3 + 1;
    return {
      cycleStart: zonedTimeToUtc(year, startMonth, 1, 0, 0, timeZone),
      cycleEnd: zonedTimeToUtc(year, startMonth + 3, 1, 0, 0, timeZone),
    };
  }
  throw new Error(`Invalid cycle key ${cycleKey}`);
}

export function previousCycleKey(cycleKey: string): string {
  return shiftCycleKey(cycleKey, -1);
}

export function nextCycleKey(cycleKey: string): string {
  return shiftCycleKey(cycleKey, 1);
}

export function currentCycleKey(
  frequency: KpiFrequency,
  now = new Date(),
  timeZone = DEFAULT_TIMEZONE,
): string {
  return getCycleKey(now, frequency, timeZone);
}

export function cycleHasEnded(cycleKey: string, now: Date, timeZone = DEFAULT_TIMEZONE): boolean {
  return getCycleBounds(cycleKey, timeZone).cycleEnd.getTime() <= now.getTime();
}

function textKey(raw: unknown): string | null {
  if (typeof raw !== "string") {
    return null;
  }
  const trimmed = raw.trim();
  const month = MONTHLY.exec(trimmed);
  if (month) {
    const monthNumber = Number(month[2]);
    if (monthNumber < 1 || monthNumber > 12) {
      return null;
    }
    return monthlyKey(Number(month[1]), monthNumber);
  }
  const quarter = QUARTERLY.exec(trimmed);
  if (quarter) {
    return `${quarter[1]}-Q${quarter[2]}`;
  }
  return null;
}

function calendarDate(
  raw: unknown,
  timeZone: string,
): { year: number; month: number } | null {
  if (raw instanceof Date && !Number.isNaN(raw.getTime())) {
    const parts = zonedParts(raw, timeZone);
    return { year: parts.year, month: parts.month };
  }
  if (typeof raw === "number" && Number.isFinite(raw)) {
    const date = new Date(Date.UTC(1899, 11, 30) + Math.round(raw) * 86_400_000);
    return { year: date.getUTCFullYear(), month: date.getUTCMonth() + 1 };
  }
  if (typeof raw === "string") {
    const dateOnly = DATE_ONLY.exec(raw.trim());
    if (dateOnly) {
      return { year: Number(dateOnly[1]), month: Number(dateOnly[2]) };
    }
    const parsed = new Date(raw);
    if (!Number.isNaN(parsed.getTime()) && raw.includes("T")) {
      const parts = zonedParts(parsed, timeZone);
      return { year: parts.year, month: parts.month };
    }
  }
  return null;
}

function matchesFrequency(cycleKey: string, frequency: KpiFrequency): boolean {
  return frequency === "MONTHLY" ? MONTHLY.test(cycleKey) : QUARTERLY.test(cycleKey);
}

function monthlyKey(year: number, month: number): string {
  const normalized = normalizeMonth(year, month);
  return `${normalized.year}-${String(normalized.month).padStart(2, "0")}`;
}

function quarterlyKey(year: number, month: number): string {
  const normalized = normalizeMonth(year, month);
  return `${normalized.year}-Q${Math.ceil(normalized.month / 3)}`;
}

function normalizeMonth(year: number, month: number): { year: number; month: number } {
  const date = new Date(Date.UTC(year, month - 1, 1));
  return { year: date.getUTCFullYear(), month: date.getUTCMonth() + 1 };
}

function shiftCycleKey(cycleKey: string, delta: number): string {
  const month = MONTHLY.exec(cycleKey);
  if (month) {
    return monthlyKey(Number(month[1]), Number(month[2]) + delta);
  }
  const quarter = QUARTERLY.exec(cycleKey);
  if (quarter) {
    return quarterlyKey(Number(quarter[1]), (Number(quarter[2]) - 1) * 3 + 1 + delta * 3);
  }
  throw new Error(`Invalid cycle key ${cycleKey}`);
}

function zonedParts(date: Date, timeZone: string) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const value = (type: string) => Number(parts.find((part) => part.type === type)?.value);
  return {
    year: value("year"),
    month: value("month"),
    day: value("day"),
    hour: value("hour"),
    minute: value("minute"),
  };
}

function zonedTimeToUtc(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
  timeZone: string,
): Date {
  const normalized = normalizeMonth(year, month);
  const dayInMonth = new Date(Date.UTC(normalized.year, normalized.month - 1, day)).getUTCDate();
  let utc = Date.UTC(normalized.year, normalized.month - 1, dayInMonth, hour, minute);
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const parts = zonedParts(new Date(utc), timeZone);
    const desired = Date.UTC(normalized.year, normalized.month - 1, dayInMonth, hour, minute);
    const actual = Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute);
    utc += desired - actual;
  }
  return new Date(utc);
}
