import type { Role } from "@prisma/client";

import { AppError } from "@/server/lib/errors";

export type PersonKpiActor = {
  id: string;
  role: Role;
};

export function missedPersonalTarget(achievementPct: number): boolean {
  return achievementPct < 100;
}

export function metPersonalTarget(achievementPct: number): boolean {
  return achievementPct >= 100;
}

export function canEditPersonKpis(
  actor: PersonKpiActor,
  person: { id: string; managerId: string | null; role: Role; departmentId: string | null },
): boolean {
  if (person.role === "ADMIN" || !person.departmentId) {
    return false;
  }
  if (actor.role === "ADMIN") {
    return true;
  }
  return actor.role === "MANAGER" && person.managerId === actor.id && person.id !== actor.id;
}

export function assertCanEditPersonKpis(
  actor: PersonKpiActor,
  person: { id: string; managerId: string | null; role: Role; departmentId: string | null },
): void {
  if (person.role === "ADMIN" || !person.departmentId) {
    throw new AppError("BUSINESS_RULE", "Admin accounts have no personal KPIs");
  }
  if (canEditPersonKpis(actor, person)) {
    return;
  }
  throw new AppError("FORBIDDEN", "You can set KPIs only for people on your team");
}

export function canViewPersonKpis(
  actor: PersonKpiActor,
  person: { id: string; managerId: string | null },
): boolean {
  if (actor.role === "ADMIN" || actor.id === person.id) {
    return true;
  }
  return actor.role === "MANAGER" && person.managerId === actor.id;
}
