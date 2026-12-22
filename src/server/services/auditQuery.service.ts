import type { Actor } from "@/server/auth/actor";
import { prisma } from "@/server/lib/db";
import { assertAdmin } from "@/server/policies/access";

export async function listAuditLog(
  actor: Actor,
  filters: { action?: string; entityType?: string; actorId?: string; from?: Date; to?: Date },
) {
  assertAdmin(actor);
  const rows = await prisma.auditLog.findMany({
    where: {
      action: filters.action,
      entityType: filters.entityType,
      actorId: filters.actorId,
      createdAt: filters.from || filters.to ? { gte: filters.from, lte: filters.to } : undefined,
    },
    include: { actor: { select: { name: true, email: true } } },
    orderBy: { createdAt: "desc" },
    take: 100,
  });
  return rows.map((row) => ({
    id: row.id,
    action: row.action,
    entityType: row.entityType,
    entityId: row.entityId,
    actor: row.actor?.name ?? "Sync",
    before: row.before,
    after: row.after,
    reason: row.reason,
    createdAt: row.createdAt,
  }));
}
