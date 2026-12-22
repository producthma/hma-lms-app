import { redirect } from "next/navigation";

import { AuditDiffTable } from "@/components/admin/audit-diff";
import { getCurrentActor } from "@/server/auth/currentUser";
import { listAuditLog } from "@/server/services/auditQuery.service";

export const instant = false;

const actions = [
  "SCORE_CHANGED_BY_SYNC",
  "KPI_CREATED_BY_SYNC",
  "KPI_UPDATED_BY_SYNC",
  "COURSE_PUBLISHED_BY_SYNC",
  "ASSIGNMENT_CREATED_MANUAL",
  "ASSIGNMENT_AUTO_CREATED",
  "ASSIGNMENT_UPDATED",
  "ASSIGNMENT_REMOVED",
  "ATTEMPTS_RESET",
  "SUBMISSION_GRADED",
  "USER_CREATED",
  "USER_DEACTIVATED",
  "USER_REACTIVATED",
  "USER_TRANSFERRED",
  "USER_EMAIL_CHANGED",
  "ROLE_CHANGED",
  "SETTING_CHANGED",
  "SYNC_RUN",
  "SYNC_FORCED",
];

export default async function AuditLogPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const actor = await getCurrentActor();
  if (!actor) {
    redirect("/login");
  }
  if (actor.role !== "ADMIN") {
    redirect("/dashboard");
  }
  const raw = await searchParams;
  const rows = await listAuditLog(actor, {
    action: first(raw.action) || undefined,
    entityType: first(raw.entityType) || undefined,
    actorId: first(raw.actorId) || undefined,
    from: first(raw.from) ? new Date(first(raw.from)) : undefined,
    to: first(raw.to) ? new Date(first(raw.to)) : undefined,
  });

  return (
    <section className="space-y-4">
      <h1 className="text-2xl font-semibold tracking-tight">Audit log</h1>
      <form className="grid gap-3 md:grid-cols-3" method="get">
        <label className="text-sm">
          Action
          <select className="mt-1 w-full rounded-md border px-2 py-1" name="action" defaultValue={first(raw.action)}>
            <option value="">All</option>
            {actions.map((action) => (
              <option key={action} value={action}>{action}</option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          Entity type
          <input className="mt-1 w-full rounded-md border px-2 py-1" name="entityType" defaultValue={first(raw.entityType)} />
        </label>
        <label className="text-sm">
          Actor id
          <input className="mt-1 w-full rounded-md border px-2 py-1" name="actorId" defaultValue={first(raw.actorId)} />
        </label>
        <label className="text-sm">
          From
          <input className="mt-1 w-full rounded-md border px-2 py-1" type="date" name="from" defaultValue={first(raw.from)} />
        </label>
        <label className="text-sm">
          To
          <input className="mt-1 w-full rounded-md border px-2 py-1" type="date" name="to" defaultValue={first(raw.to)} />
        </label>
        <button className="rounded-md border px-3 py-1 text-sm" type="submit">Filter</button>
      </form>
      {rows.length === 0 ? <p className="text-sm">No audit rows match these filters.</p> : (
        <AuditDiffTable
          rows={rows.map((row) => ({
            ...row,
            createdAt: row.createdAt.toISOString(),
          }))}
        />
      )}
    </section>
  );
}

function first(value: string | string[] | undefined): string {
  return Array.isArray(value) ? value[0] ?? "" : value ?? "";
}
