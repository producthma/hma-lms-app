import type { Role } from "@prisma/client";

import { cycleHasEnded, parseCycleKey, type KpiFrequency } from "@/server/lib/cycles";
import { AppError } from "@/server/lib/errors";

export type ResultActor = {
  id: string;
  role: Role;
  departmentId: string | null;
};

export function assertCanEnterResults(actor: ResultActor): void {
  if (actor.role !== "ADMIN" && actor.role !== "MANAGER") {
    throw new AppError("FORBIDDEN", "Only a manager or admin can enter KPI results");
  }
}

export function assertResultInScope(
  actor: ResultActor,
  employee: { id: string; managerId: string | null; departmentId: string | null },
  departmentId: string,
): void {
  assertCanEnterResults(actor);
  if (actor.role === "ADMIN") {
    return;
  }
  if (employee.id === actor.id || employee.managerId !== actor.id) {
    throw new AppError("FORBIDDEN", "You can enter results only for your own team");
  }
  if (actor.departmentId && actor.departmentId !== departmentId) {
    throw new AppError("FORBIDDEN", "You can enter results only for your own team");
  }
}

export function assertRawValue(value: number): number {
  if (!Number.isFinite(value) || value < 0) {
    throw new AppError("VALIDATION_ERROR", "Enter a raw value that is zero or greater");
  }
  return value;
}

export function assertEndedCycle(cycleKey: string, frequency: KpiFrequency, now: Date, timeZone: string): string {
  const parsed = parseCycleKey(cycleKey, frequency, timeZone);
  if (!parsed.ok) {
    throw new AppError("VALIDATION_ERROR", "Cycle does not match the KPI frequency");
  }
  if (!cycleHasEnded(parsed.cycleKey, now, timeZone)) {
    throw new AppError("BUSINESS_RULE", "Results can be entered only after the cycle has ended");
  }
  return parsed.cycleKey;
}
