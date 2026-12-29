import Link from "next/link";
import { redirect } from "next/navigation";

import { KpiCard, StatTile } from "@/components/dashboard/widgets";
import { BackLink } from "@/components/shared/back-link";
import { Banner } from "@/components/shared/banner";
import { Card, CardGrid, CardTitle } from "@/components/shared/card-grid";
import { DataTable } from "@/components/shared/data-table";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { ProgressBar } from "@/components/shared/progress-bar";
import { ProgressRing } from "@/components/shared/progress-ring";
import { SectionHeading } from "@/components/shared/section-heading";
import { SourceBadge } from "@/components/shared/source-badge";
import { StatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { uiTokens } from "@/lib/ui-tokens";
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

export function EmployeeDashboard({
  data,
  backHref,
  backLabel,
}: {
  data: Awaited<ReturnType<typeof employeeDashboard>>;
  backHref?: string;
  backLabel?: string;
}) {
  const overdueCount = data.attention.filter((item) => item.overdue).length;
  const completedCount = data.history.length;
  const trackedCount = completedCount + data.training.length;
  const completionPct = trackedCount === 0 ? 0 : Math.round((completedCount / trackedCount) * 100);
  const continueItem = data.training.find((item) => item.status === "IN_PROGRESS") ?? data.training[0];
  const continueHref = continueItem ? `/training/${continueItem.id}` : "/training";
  return (
    <section className={uiTokens.page}>
      {backHref && backLabel ? <BackLink href={backHref}>{backLabel}</BackLink> : null}
      <PageHeader
        title={data.user.name}
        description={data.user.department ?? "Employee dashboard"}
      />
      <Banner
        eyebrow="Welcome back"
        title={`Hello, ${data.user.name}`}
        description={data.user.department ?? "Your training and KPI scores"}
        actions={
          <Button variant="secondary" nativeButton={false} render={<Link href={continueHref} />}>
            Continue training
          </Button>
        }
      >
        <div className="w-full max-w-xs rounded-[18px] bg-white p-5 text-primary sm:w-72">
          <p className="text-sm text-muted-foreground">Your progress</p>
          <div className="mt-4 flex items-center gap-5">
            <div className="shrink-0">
              <ProgressRing value={completionPct} label="Training completion" />
            </div>
            <p className="min-w-0 text-sm leading-6 tabular-nums">
              <span className="block">{completedCount} of {trackedCount}</span>
              <span className="block">courses completed</span>
            </p>
          </div>
        </div>
      </Banner>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <StatTile label="Open training" value={data.training.length} />
        <StatTile label="Due soon" value={data.attention.length} />
        <StatTile label="Overdue" value={overdueCount} />
      </div>
      <div className="space-y-3">
        <SectionHeading>KPIs</SectionHeading>
        {data.kpis.length === 0 ? (
          <EmptyState title="No KPI scores yet" description="No KPI results have been synced for you yet." />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {data.kpis.map((kpi) => (
              <KpiCard key={kpi.id} href={`/kpis/${kpi.id}`} {...kpi} />
            ))}
          </div>
        )}
      </div>
      <div className="space-y-3">
        <SectionHeading>Needs attention</SectionHeading>
        {data.attention.length === 0 ? (
          <EmptyState title="Nothing due soon" description="Nothing is due in the next 7 days." />
        ) : (
          <CardGrid>
            {data.attention.map((item) => (
              <Card key={item.id}>
                <CardTitle>
                  <Link className={uiTokens.link} href={`/training/${item.id}`}>
                    {item.title}
                  </Link>
                </CardTitle>
                <p className="text-sm tabular-nums text-muted-foreground">
                  Due {item.deadline?.toISOString().slice(0, 10)}
                </p>
                {item.overdue ? <StatusBadge status="OVERDUE" /> : <StatusBadge status="ASSIGNED" />}
              </Card>
            ))}
          </CardGrid>
        )}
      </div>
      <div className="space-y-3">
        <SectionHeading>My training</SectionHeading>
        {data.training.length === 0 ? (
          <EmptyState title="No training yet" description="Assigned and self-enrolled courses appear here." />
        ) : (
          <CardGrid>
            {data.training.map((item) => (
              <Card key={item.id}>
                <CardTitle>
                  <Link className={uiTokens.link} href={`/training/${item.id}`}>
                    {item.title}
                  </Link>
                </CardTitle>
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge status={item.status} />
                  <SourceBadge source={item.source} />
                </div>
                <ProgressBar value={item.progressPct} label={`${item.title} progress`} />
                {item.kpiName ? <p className="text-sm text-muted-foreground">Assigned for KPI: {item.kpiName}</p> : null}
                {item.bestScorePct != null ? <p className="text-sm tabular-nums">Best {item.bestScorePct}%</p> : null}
              </Card>
            ))}
          </CardGrid>
        )}
      </div>
      <div className="space-y-3">
        <SectionHeading>Impact</SectionHeading>
        {data.impact.length === 0 ? (
          <EmptyState title="No completed KPI training yet" description="Impact appears after a linked course is finished." />
        ) : (
          <ul className="space-y-2 text-sm">
            {data.impact.map((item) => (
              <li key={`${item.course}-${item.kpi}`} className={uiTokens.card}>
                {item.kpi}: {item.after1 == null ? "waiting for next score" : `KPI went from ${item.baseline}% → ${item.after1}% (${item.delta} pts)`}
              </li>
            ))}
          </ul>
        )}
      </div>
      <div className="space-y-3">
        <SectionHeading>Training history</SectionHeading>
        <DataTable
          caption="Completed courses"
          rows={data.history}
          emptyTitle="No completed courses"
          emptyDescription="Finished training appears here."
          columns={[
            {
              key: "title",
              header: "Course",
              cell: (item) => (
                <Link className={uiTokens.link} href={`/training/${item.id}`}>
                  {item.title}
                </Link>
              ),
            },
            {
              key: "completed",
              header: "Completed",
              cell: (item) => item.completedAt?.toISOString().slice(0, 10) ?? "—",
            },
            {
              key: "score",
              header: "Best score",
              cell: (item) => (item.bestScorePct == null ? "—" : `${item.bestScorePct}%`),
            },
          ]}
        />
      </div>
      {data.training.length > 0 || overdueCount > 0 ? (
        <Banner
          title={overdueCount > 0 ? "Overdue training needs attention" : "Assigned training is waiting"}
          description={`${data.training.length} open course${data.training.length === 1 ? "" : "s"}${overdueCount > 0 ? `, ${overdueCount} overdue` : ""}.`}
          actions={
            <Button variant="secondary" nativeButton={false} render={<Link href={continueHref} />}>
              Continue training
            </Button>
          }
        />
      ) : null}
      <div className="space-y-3">
        <SectionHeading>Recommended from library</SectionHeading>
        {data.recommendations.length === 0 ? (
          <EmptyState title="No recommendations right now" description="Courses linked to at-risk KPIs appear here." />
        ) : (
          <CardGrid>
            {data.recommendations.map((course) => (
              <Card key={course.id}>
                <CardTitle>
                  <Link className={uiTokens.link} href={`/library/${course.id}`}>
                    {course.title}
                  </Link>
                </CardTitle>
              </Card>
            ))}
          </CardGrid>
        )}
      </div>
    </section>
  );
}
