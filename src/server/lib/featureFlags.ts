import type { Actor } from "@/server/auth/actor";
import { prisma } from "@/server/lib/db";

type Flag = { enabled?: boolean; adminsOnly?: boolean; departments?: string[] };

export async function isFeatureEnabled(flag: string, actor: Actor): Promise<boolean> {
  const row = await prisma.setting.findUnique({ where: { key: "featureFlags" } });
  const flags = row?.value && typeof row.value === "object" && !Array.isArray(row.value)
    ? row.value as Record<string, Flag>
    : {};
  const entry = flags[flag];
  if (!entry?.enabled) {
    return false;
  }
  if (entry.adminsOnly && actor.role !== "ADMIN") {
    return false;
  }
  if (entry.departments && entry.departments.length > 0 && actor.role !== "ADMIN") {
    return Boolean(actor.departmentId && entry.departments.includes(actor.departmentId));
  }
  return true;
}
