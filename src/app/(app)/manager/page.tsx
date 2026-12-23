import Link from "next/link";
import { redirect } from "next/navigation";

import { Heatmap, StatTile, SyncLabel } from "@/components/dashboard/widgets";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { SectionHeading } from "@/components/shared/section-heading";
import { uiTokens } from "@/lib/ui-tokens";
import { getCurrentActor } from "@/server/auth/currentUser";
import { managerDashboard } from "@/server/services/dashboard.service";

export const instant = false;

export default async function ManagerDashboardPage() {
  const actor = await getCurrentActor();
  if (!actor) {
    redirect("/login");
  }
  const data = await managerDashboard(actor, {});
  return (
    <section className={uiTokens.page}>
      <PageHeader title="Team dashboard" />
      <SyncLabel lastSyncedAt={data.banner.lastSyncedAt} stale={data.banner.stale} />
      <div className="space-y-2">
        <SectionHeading>Heatmap</SectionHeading>
        <Heatmap kpis={data.heatmap.kpis} rows={data.heatmap.rows} />
      </div>
      <div className="grid gap-3 md:grid-cols-3">
        <StatTile label="Assigned" value={data.tiles.assigned} />
        <StatTile label="In progress" value={data.tiles.inProgress} />
        <StatTile label="Pending review" value={data.tiles.pendingReview} />
        <StatTile label="Completed" value={data.tiles.completed} />
        <StatTile label="Overdue" value={data.tiles.overdue} />
        <StatTile label="Failed" value={data.tiles.failed} />
      </div>
      <div className="space-y-2 text-sm">
        <SectionHeading>Action list</SectionHeading>
        <p>Overdue: {data.actions.overdue.length}</p>
        <p>Reviews: {data.actions.reviews.length}</p>
        <p>Failed: {data.actions.failed.length}</p>
        <p>Critical KPI and no training: {data.actions.criticalNoTraining.length}</p>
        <p>Overload: {data.actions.overload.map((item) => item.name).join(", ") || "none"}</p>
      </div>
      <div>
        <SectionHeading>Team impact</SectionHeading>
        {data.impact.length === 0 ? <EmptyState title="No impact records yet" description="Impact appears after linked training is completed." /> : null}
        <ul className="text-sm">
          {data.impact.map((item) => (
            <li key={`${item.employee}-${item.course}`}>{item.employee} · {item.kpi} · {item.course}: {item.baseline} → {item.after1 ?? "waiting"} {item.overlap ?? ""}</li>
          ))}
        </ul>
      </div>
      <p className="text-sm">
        <Link className={uiTokens.link} href="/manager/kpis">KPI definitions</Link>
        {" · "}
        <Link className={uiTokens.link} href="/manager/assignments">Assignments</Link>
        {" · "}
        <Link className={uiTokens.link} href="/manager/reviews">Reviews</Link>
      </p>
    </section>
  );
}
