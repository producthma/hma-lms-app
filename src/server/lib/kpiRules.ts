import type { KpiDirection, KpiFrequency, Role } from "@prisma/client";

import { AppError } from "@/server/lib/errors";

export type KpiActor = {
  id: string;
  role: Role;
  departmentId: string | null;
};

export function assertCanEditKpis(actor: KpiActor, departmentId: string): void {
  if (actor.role === "ADMIN") {
    return;
  }
  if (actor.role === "MANAGER" && actor.departmentId === departmentId) {
    return;
  }
  throw new AppError("FORBIDDEN", "You can edit KPIs only for your own department");
}

export function assertCanEditCourseLinks(actor: KpiActor, departmentId: string): void {
  if (actor.role === "ADMIN") {
    return;
  }
  if (actor.role === "MANAGER" && actor.departmentId === departmentId) {
    return;
  }
  throw new AppError("FORBIDDEN", "You can change course links only for KPIs in your own department");
}

export function kpiDepartmentForCreate(actor: KpiActor, departmentId: string | undefined): string {
  if (actor.role === "MANAGER") {
    if (!actor.departmentId) {
      throw new AppError("FORBIDDEN", "You can edit KPIs only for your own department");
    }
    if (departmentId && departmentId !== actor.departmentId) {
      throw new AppError("FORBIDDEN", "You can edit KPIs only for your own department");
    }
    return actor.departmentId;
  }
  if (actor.role !== "ADMIN") {
    throw new AppError("FORBIDDEN", "You cannot edit KPIs");
  }
  if (!departmentId) {
    throw new AppError("VALIDATION_ERROR", "Choose a department");
  }
  return departmentId;
}

export function assertKpiName(name: string): string {
  const normalized = name.trim();
  if (normalized.length < 1 || normalized.length > 120) {
    throw new AppError("VALIDATION_ERROR", "KPI name must be 1 to 120 characters");
  }
  return normalized;
}

export function assertKpiUnit(unit: string): string {
  const normalized = unit.trim();
  if (normalized.length < 1 || normalized.length > 40) {
    throw new AppError("VALIDATION_ERROR", "Unit must be 1 to 40 characters");
  }
  return normalized;
}

export function assertTarget(target: number): number {
  if (!Number.isFinite(target) || target <= 0) {
    throw new AppError("VALIDATION_ERROR", "Target must be greater than 0");
  }
  return target;
}

export function assertThreshold(thresholdPct: number): number {
  if (!Number.isInteger(thresholdPct) || thresholdPct < 1 || thresholdPct > 99) {
    throw new AppError("VALIDATION_ERROR", "Threshold must be a whole number from 1 to 99");
  }
  return thresholdPct;
}

export function assertPositiveInt(value: number, label: string): number {
  if (!Number.isInteger(value) || value < 1) {
    throw new AppError("VALIDATION_ERROR", `${label} must be a whole number of at least 1`);
  }
  return value;
}

export function assertDirectionUnlocked(input: {
  scoreCount: number;
  current: KpiDirection;
  next: KpiDirection | undefined;
}): void {
  if (input.next && input.next !== input.current && input.scoreCount > 0) {
    throw new AppError(
      "BUSINESS_RULE",
      "Direction is locked because this KPI already has scores. Archive it and create a new KPI.",
    );
  }
}

export function assertFrequencyUnlocked(input: {
  scoreCount: number;
  current: KpiFrequency;
  next: KpiFrequency | undefined;
}): void {
  if (input.next && input.next !== input.current && input.scoreCount > 0) {
    throw new AppError(
      "BUSINESS_RULE",
      "Frequency is locked because this KPI already has scores. Archive it and create a new KPI.",
    );
  }
}

export function assertUniqueKpiName(
  name: string,
  existing: { id: string; name: string }[],
  ignoreId?: string,
): void {
  const taken = existing.some(
    (kpi) => kpi.id !== ignoreId && kpi.name.toLowerCase() === name.toLowerCase(),
  );
  if (taken) {
    throw new AppError("CONFLICT", "A KPI with this name already exists in the department");
  }
}
