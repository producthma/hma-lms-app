import type { Actor } from "@/server/auth/actor";
import { prisma } from "@/server/lib/db";
import { getSyncIntervalMinutes } from "@/server/lib/settings";

import { syncIsStale } from "./runSync";

export async function getSyncStatus(actor: Actor) {
  const latest = await prisma.syncRun.findFirst({
    orderBy: { startedAt: "desc" },
  });
  const lastSyncedAt = latest?.finishedAt ?? null;
  if (actor.role !== "ADMIN") {
    return { lastSyncedAt };
  }
  const interval = await getSyncIntervalMinutes();
  return {
    lastSyncedAt,
    status: latest?.status ?? null,
    stale: syncIsStale(lastSyncedAt, interval),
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
