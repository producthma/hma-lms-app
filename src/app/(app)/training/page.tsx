import { redirect } from "next/navigation";

import { PageHeader } from "@/components/shared/page-header";
import { TrainingBrowser } from "@/components/training/training-browser";
import { parseListView, uiTokens } from "@/lib/ui-tokens";
import { getCurrentActor } from "@/server/auth/currentUser";
import { listAssignments } from "@/server/services/assignment.service";

export const instant = false;

export default async function TrainingPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const actor = await getCurrentActor();
  if (!actor) {
    redirect("/login");
  }
  const params = await searchParams;
  const view = parseListView(text(params.view)) ?? "cards";
  const rows = await listAssignments(actor, { mine: true });
  return (
    <section className={uiTokens.page}>
      <PageHeader title="My Training" />
      <TrainingBrowser
        view={view}
        rows={rows.map((row) => ({
          id: row.id,
          title: row.course.title,
          status: row.status,
          source: row.source,
          kpiName: row.kpi?.name ?? null,
          progressPct: row.progressPct,
          isOverdue: row.isOverdue,
          isLate: row.isLate,
          bestScorePct: row.bestScorePct,
        }))}
      />
    </section>
  );
}

function text(value: string | string[] | undefined): string {
  return Array.isArray(value) ? value[0] ?? "" : value ?? "";
}
