import type { Actor } from "@/server/auth/actor";
import { prisma } from "@/server/lib/db";
import { appVersion, notesNewerThan, releaseNotes } from "@/lib/releaseNotes";
import { getMaintenanceMessage } from "@/server/lib/settings";

export async function health() {
  let db = false;
  try {
    await prisma.$queryRaw`SELECT 1`;
    db = true;
  } catch {
    db = false;
  }
  const latest = db
    ? await prisma.syncRun.findFirst({ orderBy: { startedAt: "desc" }, select: { status: true, finishedAt: true } })
    : null;
  return {
    ok: db,
    version: appVersion(),
    db,
    lastSync: latest ? { status: latest.status, finishedAt: latest.finishedAt } : null,
  };
}

export async function whatsNew(actor: Actor) {
  const user = await prisma.user.findUnique({ where: { id: actor.id }, select: { lastSeenVersion: true } });
  return {
    version: appVersion(),
    lastSeenVersion: user?.lastSeenVersion ?? null,
    notes: notesNewerThan(user?.lastSeenVersion ?? null),
    history: releaseNotes,
  };
}

export async function markVersionSeen(actor: Actor) {
  await prisma.user.update({
    where: { id: actor.id },
    data: { lastSeenVersion: appVersion() },
  });
  return { lastSeenVersion: appVersion() };
}

export async function shellNotices() {
  return {
    version: appVersion(),
    staging: process.env.APP_ENV === "staging",
    maintenanceMessage: await getMaintenanceMessage(),
  };
}
