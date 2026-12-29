import type { Actor } from "@/server/auth/actor";
import { prisma } from "@/server/lib/db";

export async function getSyncStatus(actor: Actor) {
  const latest = await prisma.syncRun.findFirst({
    orderBy: { startedAt: "desc" },
  });
  const lastSyncedAt = latest?.finishedAt ?? null;
  if (actor.role !== "ADMIN") {
    return { lastSyncedAt };
  }
  return {
    lastSyncedAt,
    status: latest?.status ?? null,
    runId: latest?.id ?? null,
  };
}

export async function listSyncRuns() {
  return prisma.syncRun.findMany({
    orderBy: { startedAt: "desc" },
    take: 25,
  });
}

export async function getSyncRun(id: string) {
  return prisma.syncRun.findUnique({
    where: { id },
    include: { issues: { orderBy: { rowNumber: "asc" } } },
  });
}
