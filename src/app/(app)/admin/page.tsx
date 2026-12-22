import { redirect } from "next/navigation";

import { StatTile, SyncLabel } from "@/components/dashboard/widgets";
import { getCurrentActor } from "@/server/auth/currentUser";
import { adminDashboard } from "@/server/services/dashboard.service";

export const instant = false;

export default async function AdminDashboardPage() {
  const actor = await getCurrentActor();
  if (!actor) {
    redirect("/login");
  }
  const data = await adminDashboard(actor, {});
  return (
    <section className="space-y-6">
      <h1 className="text-2xl font-semibold">Organisation dashboard</h1>
      <SyncLabel lastSyncedAt={data.banner.lastSyncedAt} stale={data.banner.stale} />
      <div className="grid gap-3 md:grid-cols-3">
        <StatTile label="Active users" value={data.tiles.activeUsers} />
        <StatTile label="Active learners" value={data.tiles.activeLearners} />
        <StatTile label="Completion rate" value={data.tiles.completionRate ?? "—"} />
        <StatTile label="On-time rate" value={data.tiles.onTimeRate ?? "—"} />
        <StatTile label="Average score" value={data.tiles.averageBestScore ?? "—"} />
      </div>
      <div>
        <h2 className="text-lg font-medium">KPI health by department</h2>
        <ul className="text-sm">
          {data.kpiHealth.map((row) => (
            <li key={row.departmentId ?? row.name}>{row.name}: on track {row.onTrack}%, at risk {row.atRisk}%, critical {row.critical}% ({row.total})</li>
          ))}
        </ul>
      </div>
      <div>
        <h2 className="text-lg font-medium">Overdue and failed</h2>
        <p className="text-sm">Overdue {data.overdue.length}. Failed {data.failed.length}.</p>
        <a className="text-sm underline" href="/api/dashboard/admin?format=csv">Download CSV</a>
      </div>
      <div>
        <h2 className="text-lg font-medium">Course performance</h2>
        <ul className="text-sm">
          {data.courses.map((course) => (
            <li key={course.courseId}>{course.title}: {course.enrollments} enrolled, completion {course.completionRate ?? "—"}, score {course.averageBestScore ?? "—"}, pass {course.passRate ?? "—"}</li>
          ))}
        </ul>
      </div>
      <p className="text-sm">Library views {data.library.views}. Self-enrolled {data.library.selfEnrolled}. Assigned {data.library.assigned}.</p>
    </section>
  );
}
