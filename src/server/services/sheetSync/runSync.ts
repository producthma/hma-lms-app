import type { Prisma, SyncTrigger } from "@prisma/client";

import { AppError } from "@/server/lib/errors";
import { prisma } from "@/server/lib/db";
import { getSyncMassDeactivationPct } from "@/server/lib/settings";

import { applyCourseSync } from "./applyCourseSync";
import { issueFingerprint } from "@/server/lib/notificationRules";
import { deliverEmail, notify } from "@/server/services/notification.service";

import { applyKpiSync } from "./applyKpiSync";
import { GoogleSheetReader } from "./googleSheetReader";
import { planOrgSync } from "./planOrgSync";
import type { DbDepartment, DbUser, OrgSyncPlan, SheetReader } from "./types";

const STALE_LOCK_MS = 15 * 60 * 1000;

export async function runSync(input: {
  trigger: SyncTrigger;
  actorId?: string | null;
  force?: boolean;
  reader?: SheetReader;
  now?: Date;
}) {
  if (process.env.SYNC_PAUSED === "true") {
    return { paused: true as const };
  }
  const now = input.now ?? new Date();
  await releaseStaleLock(now);
  const running = await prisma.syncRun.findFirst({
    where: { status: "RUNNING" },
    orderBy: { startedAt: "desc" },
  });
  if (running) {
    throw new AppError("BUSINESS_RULE", "A sync is already running.", {
      code: "SYNC_ALREADY_RUNNING",
    });
  }

  const run = await prisma.syncRun.create({
    data: {
      trigger: input.trigger,
      triggeredById: input.actorId ?? null,
      force: input.force ?? false,
      status: "RUNNING",
    },
  });

  try {
    const reader = input.reader ?? new GoogleSheetReader();
    const tabs = await reader.readTabs();
    const [departments, users] = await Promise.all([
      loadDepartments(),
      loadUsers(),
    ]);
    const plan = planOrgSync({
      tabs,
      departments,
      users,
      force: input.force,
      massDeactivationPct: await getSyncMassDeactivationPct(),
    });
    if (!plan.aborted) {
      const pending = await applyPlan(plan, run.id, input.actorId ?? null, now);
      for (const id of pending) {
        await deliverEmail(id);
      }
    }
    const kpiPlan = plan.aborted
      ? null
      : await applyKpiSync({
          tabs,
          syncRunId: run.id,
          actorId: input.actorId ?? null,
          now,
          writeScores: false,
        });
    const coursePlan = plan.aborted ? null : await applyCourseSync({ tabs, actorId: input.actorId ?? null });
    const scorePlan = plan.aborted
      ? null
      : await applyKpiSync({
          tabs,
          syncRunId: run.id,
          actorId: input.actorId ?? null,
          now,
          writeDefinitions: false,
        });
    const issues = [...plan.issues, ...(kpiPlan?.issues ?? []), ...(coursePlan?.issues ?? [])];
    const attention = [...(kpiPlan?.issues ?? []), ...(coursePlan?.issues ?? [])].some((issue) => issue.severity === "ERROR");
    const finished = await prisma.syncRun.update({
      where: { id: run.id },
      data: {
        status: attention && plan.status === "SUCCESS" ? "PARTIAL" : plan.status,
        finishedAt: now,
        summary: {
          ...plan.summary,
          ...(kpiPlan?.summary ?? {}),
          ...(coursePlan?.summary ?? {}),
          autoAssign: scorePlan?.autoAssign ?? { created: 0, skipped: [] },
          missingFromSheet: plan.missingFromSheet,
        },
      },
    });
    if (issues.length > 0) {
      await prisma.syncIssue.createMany({
        data: issues.map((item) => ({ ...item, syncRunId: run.id })),
      });
    }
    await writeSyncAudits(run.id, input.actorId ?? null, Boolean(input.force), {
      status: finished.status,
      summary: finished.summary,
    });
    await notifyAdmins(finished.status, issues, run.id);
    return finished;
  } catch (error) {
    const summary = { error: error instanceof Error ? error.message : "Sync failed" };
    await prisma.syncRun.update({
      where: { id: run.id },
      data: {
        status: "FAILED",
        finishedAt: now,
        summary,
      },
    });
    await writeSyncAudits(run.id, input.actorId ?? null, Boolean(input.force), {
      status: "FAILED",
      summary,
    });
    await notifyFailure(run.id);
    throw error;
  }
}

async function writeSyncAudits(
  runId: string,
  actorId: string | null,
  force: boolean,
  after: Prisma.InputJsonValue,
) {
  await prisma.auditLog.create({
    data: {
      actorId,
      action: "SYNC_RUN",
      entityType: "SyncRun",
      entityId: runId,
      after,
      reason: actorId ? "Sync now" : null,
    },
  });
  if (force) {
    await prisma.auditLog.create({
      data: {
        actorId,
        action: "SYNC_FORCED",
        entityType: "SyncRun",
        entityId: runId,
        after,
        reason: "Sync now (force)",
      },
    });
  }
}

async function releaseStaleLock(now: Date) {
  const cutoff = new Date(now.getTime() - STALE_LOCK_MS);
  await prisma.syncRun.updateMany({
    where: { status: "RUNNING", startedAt: { lt: cutoff } },
    data: { status: "FAILED", finishedAt: now },
  });
}

async function loadDepartments(): Promise<DbDepartment[]> {
  const rows = await prisma.department.findMany({
    select: { id: true, name: true, managerId: true },
  });
  return rows;
}

async function loadUsers(): Promise<DbUser[]> {
  const rows = await prisma.user.findMany({
    include: {
      department: { select: { name: true } },
      manager: { select: { email: true } },
    },
  });
  return rows.map((user) => ({
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    status: user.status,
    departmentName: user.department?.name ?? null,
    managerEmail: user.manager?.email ?? null,
    jobTitle: user.jobTitle,
    employeeCode: user.employeeCode,
  }));
}

async function applyPlan(plan: OrgSyncPlan, syncRunId: string, actorId: string | null, now: Date) {
  const pending: string[] = [];
  await prisma.$transaction(async (tx) => {
    const departmentIds = new Map<string, string>();
    if (plan.applyDepartments) {
      for (const department of plan.departmentsToUpsert) {
        const saved = department.existingId
          ? await tx.department.update({
              where: { id: department.existingId },
              data: { name: department.name },
            })
          : await tx.department.create({ data: { name: department.name } });
        departmentIds.set(department.name.toLowerCase(), saved.id);
      }
    }
    const existingDepartments = await tx.department.findMany({ select: { id: true, name: true } });
    for (const department of existingDepartments) {
      departmentIds.set(department.name.toLowerCase(), department.id);
    }

    const userIds = new Map<string, string>();
    if (plan.applyUsers) {
      for (const user of plan.usersToUpsert) {
        const existing = user.existingId
          ? await tx.user.findUnique({ where: { id: user.existingId } })
          : await tx.user.findUnique({ where: { email: user.email } });
        const departmentId = user.departmentName
          ? departmentIds.get(user.departmentName.toLowerCase()) ?? null
          : null;
        const saved = existing
          ? await tx.user.update({
              where: { id: existing.id },
              data: {
                email: user.email,
                name: user.name,
                role: user.role,
                status: user.status,
                departmentId,
                jobTitle: user.jobTitle,
                employeeCode: user.employeeCode,
                deactivatedAt: user.status === "INACTIVE" ? existing.deactivatedAt ?? now : null,
              },
            })
          : await tx.user.create({
              data: {
                email: user.email,
                name: user.name,
                role: user.role,
                status: user.status,
                departmentId,
                jobTitle: user.jobTitle,
                employeeCode: user.employeeCode,
                deactivatedAt: user.status === "INACTIVE" ? now : null,
              },
            });
        userIds.set(user.email, saved.id);
        if (!existing) {
          await tx.auditLog.create({
            data: {
              actorId,
              action: "USER_CREATED",
              entityType: "User",
              entityId: saved.id,
              after: { email: user.email, role: user.role },
            },
          });
        } else {
          await writeUserAudits(tx, actorId, existing, user, saved.id);
        }
        if (existing?.status === "ACTIVE" && user.status === "INACTIVE") {
          await tx.assignment.updateMany({
            where: {
              userId: saved.id,
              status: { in: ["ASSIGNED", "IN_PROGRESS", "PENDING_REVIEW"] },
            },
            data: { status: "CANCELLED" },
          });
          if (existing.managerId) {
            const noticeId = await notify({
              userId: existing.managerId,
              type: "GENERIC",
              title: "Employee deactivated",
              body: `${user.name} was set inactive by the sheet sync.`,
              dedupeKey: `USER_DEACTIVATED:${saved.id}:${syncRunId}`,
            }, tx);
            if (noticeId) {
              pending.push(noticeId);
            }
          }
        }
        if (existing && existing.departmentId !== departmentId) {
          await tx.auditLog.create({
            data: {
              actorId,
              action: "USER_TRANSFERRED",
              entityType: "User",
              entityId: saved.id,
              before: { departmentId: existing.departmentId },
              after: { departmentId },
            },
          });
        }
        if (existing && existing.role !== user.role) {
          const admins = await tx.user.findMany({
            where: { role: "ADMIN", status: "ACTIVE" },
            select: { id: true },
          });
          for (const admin of admins) {
            const noticeId = await notify({
              userId: admin.id,
              type: "ROLE_CHANGED_ALERT",
              title: "Role changed",
              body: `${user.email} is now ${user.role}.`,
              dedupeKey: `ROLE_CHANGED:${saved.id}:${user.role}:${syncRunId}:${admin.id}`,
            }, tx);
            if (noticeId) {
              pending.push(noticeId);
            }
          }
        }
      }
    }

    const allUsers = await tx.user.findMany({ select: { id: true, email: true } });
    for (const user of allUsers) {
      userIds.set(user.email, user.id);
    }
    if (plan.applyDepartments) {
      for (const head of plan.heads) {
        const departmentId = departmentIds.get(head.departmentName.toLowerCase());
        const managerId = userIds.get(head.managerEmail);
        if (departmentId && managerId) {
          await tx.department.update({
            where: { id: departmentId },
            data: { managerId },
          });
        }
      }
    }

    for (const user of plan.usersToUpsert) {
      const userId = userIds.get(user.email);
      const managerId = user.managerEmail ? userIds.get(user.managerEmail) ?? null : null;
      if (userId) {
        await tx.user.update({ where: { id: userId }, data: { managerId } });
      }
    }
  });
  return pending;
}

async function writeUserAudits(
  tx: Prisma.TransactionClient,
  actorId: string | null,
  existing: { email: string; role: string; status: string; departmentId: string | null; managerId: string | null },
  next: { email: string; role: string; status: string },
  entityId: string,
) {
  if (existing.email !== next.email) {
    await tx.auditLog.create({
      data: {
        actorId,
        action: "USER_EMAIL_CHANGED",
        entityType: "User",
        entityId,
        before: { email: existing.email },
        after: { email: next.email },
      },
    });
  }
  if (existing.role !== next.role) {
    await tx.auditLog.create({
      data: {
        actorId,
        action: "ROLE_CHANGED",
        entityType: "User",
        entityId,
        before: { role: existing.role },
        after: { role: next.role },
      },
    });
  }
  if (existing.status === "ACTIVE" && next.status === "INACTIVE") {
    await tx.auditLog.create({
      data: { actorId, action: "USER_DEACTIVATED", entityType: "User", entityId },
    });
  }
  if (existing.status === "INACTIVE" && next.status === "ACTIVE") {
    await tx.auditLog.create({
      data: { actorId, action: "USER_REACTIVATED", entityType: "User", entityId },
    });
  }
}

async function notifyAdmins(status: string, issues: { code: string; tab: string; rowKey: string | null; message: string }[], syncRunId: string) {
  const previous = await prisma.syncRun.findFirst({
    where: { id: { not: syncRunId }, status: { not: "RUNNING" } },
    orderBy: { startedAt: "desc" },
    include: { issues: { select: { code: true, tab: true, rowKey: true, message: true } } },
  });
  const fingerprint = issueFingerprint(issues);
  const previousFingerprint = previous ? issueFingerprint(previous.issues) : "";
  const newIssues = issues.length > 0 && fingerprint !== previousFingerprint;
  if (status !== "FAILED" && !newIssues) {
    return;
  }
  const admins = await prisma.user.findMany({
    where: { role: "ADMIN", status: "ACTIVE" },
    select: { id: true },
  });
  for (const admin of admins) {
    await notify({
      userId: admin.id,
      type: "SYNC_FAILED",
      title: status === "FAILED" ? "Sync failed" : "Sync has new issues",
      body: status === "FAILED" ? "The sheet sync failed." : `${issues.length} sync issue${issues.length === 1 ? "" : "s"} need attention.`,
      link: "/admin/sync",
      dedupeKey: `SYNC_STATUS:${syncRunId}:${admin.id}`,
    });
  }
}

async function notifyFailure(syncRunId: string) {
  await notifyAdmins("FAILED", [], syncRunId);
}

export function syncIsStale(lastSyncedAt: Date | null, intervalMinutes: number, now = new Date()): boolean {
  if (!lastSyncedAt) {
    return true;
  }
  return now.getTime() - lastSyncedAt.getTime() > intervalMinutes * 3 * 60 * 1000;
}
