import { redirect } from "next/navigation";

import { AuditDiffTable } from "@/components/admin/audit-diff";
import { NativeSelect } from "@/components/shared/native-select";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { parseListView, uiTokens } from "@/lib/ui-tokens";
import { getCurrentActor } from "@/server/auth/currentUser";
import { listAuditLog } from "@/server/services/auditQuery.service";

export const instant = false;

const actions = [
  "SCORE_CHANGED_BY_SYNC",
  "RESULT_DRAFT_SAVED",
  "SCORE_RECORDED",
  "SCORE_CORRECTED",
  "KPI_CREATED_BY_SYNC",
  "KPI_UPDATED_BY_SYNC",
  "KPI_CREATED",
  "KPI_UPDATED",
  "KPI_ARCHIVED",
  "KPI_RESTORED",
  "KPI_COURSE_LINKED",
  "KPI_COURSE_UNLINKED",
  "KPI_EXCLUSION_ADDED",
  "KPI_EXCLUSION_REMOVED",
  "KPI_PERSON_ASSIGNED",
  "KPI_PERSON_REASSIGNED",
  "KPI_PERSON_TARGET_UPDATED",
  "KPI_PERSON_ENDED",
  "COURSE_PUBLISHED_BY_SYNC",
  "COURSE_CREATED",
  "COURSE_UPDATED",
  "COURSE_PUBLISHED",
  "COURSE_ARCHIVED",
  "COURSE_RESTORED",
  "COURSE_DELETED",
  "COURSE_CONTENT_ADDED",
  "COURSE_CONTENT_UPDATED",
  "COURSE_CONTENT_ARCHIVED",
  "COURSE_ASSESSMENT_UPDATED",
  "COURSE_QUESTION_ADDED",
  "COURSE_QUESTION_UPDATED",
  "COURSE_QUESTION_ARCHIVED",
  "ASSIGNMENT_CREATED_MANUAL",
  "ASSIGNMENT_AUTO_CREATED",
  "ASSIGNMENT_UPDATED",
  "ASSIGNMENT_REMOVED",
  "ATTEMPTS_RESET",
  "SUBMISSION_GRADED",
  "DEPARTMENT_CREATED",
  "DEPARTMENT_RENAMED",
  "DEPARTMENT_HEAD_CHANGED",
  "DEPARTMENT_ARCHIVED",
  "DEPARTMENT_RESTORED",
  "USER_CREATED",
  "USER_UPDATED",
  "USER_DEACTIVATED",
  "USER_REACTIVATED",
  "USER_TRANSFERRED",
  "USER_EMAIL_CHANGED",
  "ROLE_CHANGED",
  "SETTING_CHANGED",
  "EMAIL_TEST",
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
  const view = parseListView(first(raw.view)) ?? "table";
  const rows = await listAuditLog(actor, {
    action: first(raw.action) || undefined,
    entityType: first(raw.entityType) || undefined,
    actorId: first(raw.actorId) || undefined,
    from: first(raw.from) ? new Date(first(raw.from)) : undefined,
    to: first(raw.to) ? new Date(first(raw.to)) : undefined,
  });

  return (
    <section className={uiTokens.page}>
      <PageHeader title="Audit log" />
      <form className="grid gap-3 md:grid-cols-3" method="get">
        <input type="hidden" name="view" value={view} />
        <label className="text-sm">
          Action
          <NativeSelect className="mt-1" name="action" defaultValue={first(raw.action)}>
            <option value="">All</option>
            {actions.map((action) => (
              <option key={action} value={action}>{action}</option>
            ))}
          </NativeSelect>
        </label>
        <label className="text-sm">
          Entity type
          <Input className="mt-1" name="entityType" defaultValue={first(raw.entityType)} />
        </label>
        <label className="text-sm">
          Actor id
          <Input className="mt-1" name="actorId" defaultValue={first(raw.actorId)} />
        </label>
        <label className="text-sm">
          From
          <Input className="mt-1" type="date" name="from" defaultValue={first(raw.from)} />
        </label>
        <label className="text-sm">
          To
          <Input className="mt-1" type="date" name="to" defaultValue={first(raw.to)} />
        </label>
        <Button type="submit" variant="primary">Filter</Button>
      </form>
      <AuditDiffTable
        view={view}
        rows={rows.map((row) => ({
          ...row,
          createdAt: row.createdAt.toISOString(),
        }))}
      />
    </section>
  );
}

function first(value: string | string[] | undefined): string {
  return Array.isArray(value) ? value[0] ?? "" : value ?? "";
}
