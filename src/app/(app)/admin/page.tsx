import { redirect } from "next/navigation";

import { StatTile } from "@/components/dashboard/widgets";
import { Banner } from "@/components/shared/banner";
import { Card, CardGrid, CardTitle } from "@/components/shared/card-grid";
import { ProgressRing } from "@/components/shared/progress-ring";
import { DataTable } from "@/components/shared/data-table";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { SectionHeading } from "@/components/shared/section-heading";
import { StatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { uiTokens } from "@/lib/ui-tokens";
import { getCurrentActor } from "@/server/auth/currentUser";
import { adminDashboard } from "@/server/services/dashboard.service";

export const instant = false;

export default async function AdminDashboardPage() {
  const actor = await getCurrentActor();
  if (!actor) {
    redirect("/login");
  }
  const data = await adminDashboard(actor, {});
  const courses = data.courses.map((course) => ({ ...course, id: course.courseId }));
  return (
    <section className={uiTokens.page}>
      <PageHeader
        title="Organisation dashboard"
        actions={
          <Button variant="secondary" nativeButton={false} render={<a href="/api/dashboard/admin?format=csv" />}>
            Download CSV
          </Button>
        }
      />
      <Banner
        eyebrow="Organisation"
        title="Training across HMA"
        description={`${data.tiles.activeUsers} active users and ${data.tiles.activeLearners} active learners.`}
      >
        {typeof data.tiles.completionRate === "number" ? (
          <div className="rounded-[18px] bg-white p-4 text-primary">
            <p className="text-sm text-muted-foreground">Completion rate</p>
            <div className="mt-2">
              <ProgressRing value={data.tiles.completionRate} label="Organisation completion rate" />
            </div>
          </div>
        ) : null}
      </Banner>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <StatTile label="Active users" value={data.tiles.activeUsers} />
        <StatTile label="Active learners" value={data.tiles.activeLearners} />
        <StatTile label="Completion rate" value={data.tiles.completionRate ?? "—"} />
        <StatTile label="On-time rate" value={data.tiles.onTimeRate ?? "—"} />
        <StatTile label="Average score" value={data.tiles.averageBestScore ?? "—"} />
      </div>
      <div className="space-y-3">
        <SectionHeading>KPI health by department</SectionHeading>
        {data.kpiHealth.length === 0 ? (
          <EmptyState title="No department scores yet" description="KPI health appears after scores are synced." />
        ) : (
          <CardGrid>
            {data.kpiHealth.map((row) => (
              <Card key={row.departmentId ?? row.name}>
                <CardTitle>{row.name}</CardTitle>
                <p className="text-sm tabular-nums text-muted-foreground">{row.total} scored KPIs</p>
                <HealthBar onTrack={row.onTrack} atRisk={row.atRisk} critical={row.critical} />
                <div className="flex flex-wrap gap-2 text-sm">
                  <span className="inline-flex items-center gap-1">
                    <StatusBadge status="ON_TRACK" />
                    <span className="tabular-nums">{row.onTrack}%</span>
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <StatusBadge status="AT_RISK" />
                    <span className="tabular-nums">{row.atRisk}%</span>
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <StatusBadge status="CRITICAL" />
                    <span className="tabular-nums">{row.critical}%</span>
                  </span>
                </div>
              </Card>
            ))}
          </CardGrid>
        )}
      </div>
      <div className="space-y-3">
        <SectionHeading>Overdue</SectionHeading>
        <DataTable
          caption="Overdue assignments"
          rows={data.overdue}
          emptyTitle="No overdue training"
          emptyDescription="Assignments past their deadline appear here."
          columns={[
            { key: "employee", header: "Employee", cell: (row) => row.employee },
            { key: "course", header: "Course", cell: (row) => row.course },
            {
              key: "deadline",
              header: "Deadline",
              cell: (row) => row.deadline?.toISOString().slice(0, 10) ?? "—",
            },
            { key: "status", header: "Status", cell: () => <StatusBadge status="OVERDUE" /> },
          ]}
        />
      </div>
      <div className="space-y-3">
        <SectionHeading>Failed</SectionHeading>
        <DataTable
          caption="Failed assignments"
          rows={data.failed}
          emptyTitle="No failed training"
          emptyDescription="Failed assignments appear here."
          columns={[
            { key: "employee", header: "Employee", cell: (row) => row.employee },
            { key: "course", header: "Course", cell: (row) => row.course },
            { key: "status", header: "Status", cell: (row) => <StatusBadge status={row.status} /> },
          ]}
        />
      </div>
      <div className="space-y-3">
        <SectionHeading>Course performance</SectionHeading>
        <DataTable
          caption="Course performance"
          rows={courses}
          emptyTitle="No course activity yet"
          emptyDescription="Enrolments and scores appear here."
          columns={[
            { key: "title", header: "Course", cell: (course) => course.title },
            { key: "enrollments", header: "Enrolled", cell: (course) => course.enrollments },
            { key: "completion", header: "Completion", cell: (course) => course.completionRate ?? "—" },
            { key: "score", header: "Score", cell: (course) => course.averageBestScore ?? "—" },
            { key: "pass", header: "Pass", cell: (course) => course.passRate ?? "—" },
          ]}
        />
      </div>
      <div className="space-y-3">
        <SectionHeading>Library</SectionHeading>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <StatTile label="Library views" value={data.library.views} />
          <StatTile label="Self-enrolled" value={data.library.selfEnrolled} />
          <StatTile label="Assigned" value={data.library.assigned} />
        </div>
        {data.library.top.length === 0 ? (
          <EmptyState title="No library views yet" description="Popular content appears here after learners open it." />
        ) : (
          <DataTable
            caption="Most viewed library content"
            rows={data.library.top.map((item, index) => ({ ...item, id: `${item.title}-${index}` }))}
            emptyTitle="No library views yet"
            columns={[
              { key: "title", header: "Course", cell: (item) => item.title },
              { key: "views", header: "Views", cell: (item) => item.views },
            ]}
          />
        )}
      </div>
    </section>
  );
}

function HealthBar({ onTrack, atRisk, critical }: { onTrack: number; atRisk: number; critical: number }) {
  return (
    <div className="flex h-3 overflow-hidden rounded-full bg-tint-strong" aria-hidden="true">
      <div className="bg-success-fg" style={{ width: `${onTrack}%` }} />
      <div className="bg-warning-fg" style={{ width: `${atRisk}%` }} />
      <div className="bg-danger-fg" style={{ width: `${critical}%` }} />
    </div>
  );
}
