import Link from "next/link";
import { redirect } from "next/navigation";

import { KpiCard, StatTile, StatusBadge, SyncLabel } from "@/components/dashboard/widgets";
import { getCurrentActor } from "@/server/auth/currentUser";
import { employeeDashboard } from "@/server/services/dashboard.service";

export const instant = false;

export default async function DashboardPage() {
  const actor = await getCurrentActor();
  if (!actor) {
    redirect("/login");
  }
  const data = await employeeDashboard(actor);
  return <EmployeeDashboard data={data} />;
}

export function EmployeeDashboard({ data }: { data: Awaited<ReturnType<typeof employeeDashboard>> }) {
  return (
    <section className="space-y-6">
      <h1 className="text-2xl font-semibold">{data.user.name}</h1>
      <SyncLabel lastSyncedAt={data.banner.lastSyncedAt} stale={data.banner.stale} />
      <div className="grid gap-3 md:grid-cols-3">
        {data.kpis.length === 0 ? <p>Your manager has not recorded scores.</p> : null}
        {data.kpis.map((kpi) => (
          <KpiCard key={kpi.id} href={`/kpis/${kpi.id}`} {...kpi} />
        ))}
      </div>
      <div>
        <h2 className="text-lg font-medium">Needs attention</h2>
        {data.attention.length === 0 ? <p className="text-sm text-muted-foreground">Nothing due in the next 7 days.</p> : null}
        <ul className="space-y-2">
          {data.attention.map((item) => (
            <li key={item.id} className="flex items-center justify-between gap-3 text-sm">
              <span>{item.title} · {item.deadline?.toISOString().slice(0, 10)}{item.overdue ? " · Overdue" : ""}</span>
              <Link className="underline" href={`/training/${item.id}`}>Continue</Link>
            </li>
          ))}
        </ul>
      </div>
      <div>
        <h2 className="text-lg font-medium">My training</h2>
        {data.training.length === 0 ? <p>No training yet.</p> : null}
        <ul className="space-y-2">
          {data.training.map((item) => (
            <li key={item.id} className="rounded-xl border p-3 text-sm">
              <Link className="underline" href={`/training/${item.id}`}>{item.title}</Link>
              <div className="mt-1 flex flex-wrap items-center gap-2">
                <StatusBadge status={item.status} />
                <span>{item.progressPct}%</span>
                <span>{sourceLabel(item.source, item.kpiName)}</span>
                {item.bestScorePct != null ? <span>Best {item.bestScorePct}%</span> : null}
              </div>
            </li>
          ))}
        </ul>
      </div>
      <div>
        <h2 className="text-lg font-medium">Impact</h2>
        {data.impact.length === 0 ? <p className="text-sm text-muted-foreground">No completed KPI training yet.</p> : null}
        <ul className="space-y-1 text-sm">
          {data.impact.map((item) => (
            <li key={`${item.course}-${item.kpi}`}>
              {item.kpi}: {item.after1 == null ? "waiting for next score" : `KPI went from ${item.baseline}% → ${item.after1}% (${item.delta} pts)`}
            </li>
          ))}
        </ul>
      </div>
      <div>
        <h2 className="text-lg font-medium">Training history</h2>
        {data.history.length === 0 ? <p className="text-sm text-muted-foreground">No completed courses.</p> : null}
        <ul className="text-sm">
          {data.history.map((item) => (
            <li key={item.id}>{item.title} · {item.completedAt?.toISOString().slice(0, 10)} · {item.bestScorePct ?? "—"}</li>
          ))}
        </ul>
      </div>
      <div>
        <h2 className="text-lg font-medium">Recommended from library</h2>
        {data.recommendations.length === 0 ? <p className="text-sm text-muted-foreground">No recommendations right now.</p> : null}
        <div className="grid gap-2 md:grid-cols-3">
          {data.recommendations.map((course) => (
            <Link key={course.id} className="rounded-xl border p-3 text-sm underline" href={`/library/${course.id}`}>{course.title}</Link>
          ))}
        </div>
      </div>
      <StatTile label="Open training" value={data.training.length} />
    </section>
  );
}

function sourceLabel(source: string, kpiName: string | null) {
  if (source === "KPI_AUTO") {
    return `Assigned for KPI: ${kpiName ?? "KPI"}`;
  }
  if (source === "MANAGER") {
    return "Assigned by manager";
  }
  return "Self-enrolled";
}
