import Link from "next/link";
import { redirect } from "next/navigation";

import { SyncIssuesBrowser } from "@/components/admin/sync-issues-browser";
import { PageHeader } from "@/components/shared/page-header";
import { SectionHeading } from "@/components/shared/section-heading";
import { StatusBadge } from "@/components/shared/status-badge";
import { syncedAtDescription } from "@/lib/synced-at";
import { parseListView, uiTokens } from "@/lib/ui-tokens";
import { getCurrentActor } from "@/server/auth/currentUser";
import { getSyncRun, getSyncStatus, listSyncRuns } from "@/server/services/sheetSync/syncQueries";

import { SyncNowButton } from "./sync-now-button";

export const instant = false;

export default async function SyncPage({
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
  const params = await searchParams;
  const view = parseListView(text(params.view)) ?? "table";
  const status = await getSyncStatus(actor);
  const runs = await listSyncRuns();
  const latest = status.runId ? await getSyncRun(status.runId) : null;
  const staging = process.env.APP_ENV === "staging";

  return (
    <section className={uiTokens.page}>
      <PageHeader
        title="Sync"
        description={await syncedAtDescription(status.lastSyncedAt)}
      />
      {staging ? (
        <p className={`${uiTokens.radius} border border-warning-fg p-3 text-sm`}>STAGING environment. This sync does not use the production sheet.</p>
      ) : null}
      {status.status === "PARTIAL" || status.status === "FAILED" || status.stale ? (
        <p className={`${uiTokens.card} text-sm`} role="status">
          The latest sync is {status.status ?? "missing"}
          {status.stale ? " or older than three intervals" : ""}.
        </p>
      ) : null}
      <SyncNowButton />
      {latest ? (
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <SectionHeading>Latest run</SectionHeading>
            <Link href={`/api/sync/runs/${latest.id}?format=csv`} className={uiTokens.link}>
              Download CSV
            </Link>
          </div>
          <SyncIssuesBrowser
            view={view}
            issues={latest.issues.map((issue) => ({
              id: issue.id,
              tab: issue.tab,
              rowNumber: issue.rowNumber == null ? "—" : String(issue.rowNumber),
              rowKey: issue.rowKey ?? "—",
              code: issue.code,
              message: issue.message,
            }))}
          />
        </div>
      ) : null}
      <div className="space-y-2">
        <SectionHeading>Recent runs</SectionHeading>
        <ul className="space-y-2 text-sm">
          {runs.map((run) => (
            <li key={run.id} className="flex flex-wrap items-center gap-2">
              <span className="tabular-nums">{run.startedAt.toISOString()}</span>
              <StatusBadge status={run.status} />
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

function text(value: string | string[] | undefined): string {
  return Array.isArray(value) ? value[0] ?? "" : value ?? "";
}
