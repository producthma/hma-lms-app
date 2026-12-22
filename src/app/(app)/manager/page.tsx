import Link from "next/link";
import { redirect } from "next/navigation";

import { Heatmap, StatTile, SyncLabel } from "@/components/dashboard/widgets";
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
    <section className="space-y-6">
      <h1 className="text-2xl font-semibold">Team dashboard</h1>
      <SyncLabel lastSyncedAt={data.banner.lastSyncedAt} stale={data.banner.stale} />
      <Heatmap kpis={data.heatmap.kpis} rows={data.heatmap.rows} />
      <div className="grid gap-3 md:grid-cols-3">
        <StatTile label="Assigned" value={data.tiles.assigned} />
        <StatTile label="In progress" value={data.tiles.inProgress} />
        <StatTile label="Pending review" value={data.tiles.pendingReview} />
        <StatTile label="Completed" value={data.tiles.completed} />
        <StatTile label="Overdue" value={data.tiles.overdue} />
        <StatTile label="Failed" value={data.tiles.failed} />
      </div>
      <div className="space-y-2 text-sm">
        <h2 className="text-lg font-medium">Action list</h2>
        <p>Overdue: {data.actions.overdue.length}</p>
        <p>Reviews: {data.actions.reviews.length}</p>
        <p>Failed: {data.actions.failed.length}</p>
        <p>Critical KPI and no training: {data.actions.criticalNoTraining.length}</p>
        <p>Overload: {data.actions.overload.map((item) => item.name).join(", ") || "none"}</p>
      </div>
      <div>
        <h2 className="text-lg font-medium">Team impact</h2>
        {data.impact.length === 0 ? <p className="text-sm text-muted-foreground">No impact records yet.</p> : null}
        <ul className="text-sm">
          {data.impact.map((item) => (
            <li key={`${item.employee}-${item.course}`}>{item.employee} · {item.kpi} · {item.course}: {item.baseline} → {item.after1 ?? "waiting"} {item.overlap ?? ""}</li>
          ))}
        </ul>
      </div>
      <p className="text-sm">
        <Link className="underline" href="/manager/kpis">KPI definitions</Link>
        {" · "}
        <Link className="underline" href="/manager/assignments">Assignments</Link>
        {" · "}
        <Link className="underline" href="/manager/reviews">Reviews</Link>
      </p>
    </section>
  );
}
