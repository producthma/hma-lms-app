import Link from "next/link";
import { notFound, redirect } from "next/navigation";

import { KpiTrendChart } from "@/components/charts/kpi-trend-chart";
import { ReasonText } from "@/components/kpis/reason-text";
import { BackLink } from "@/components/shared/back-link";
import { Card } from "@/components/shared/card-grid";
import { DataTable } from "@/components/shared/data-table";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { SectionHeading } from "@/components/shared/section-heading";
import { StatusBadge } from "@/components/shared/status-badge";
import { uiTokens } from "@/lib/ui-tokens";
import { getCurrentActor } from "@/server/auth/currentUser";
import { AppError } from "@/server/lib/errors";
import { getKpi } from "@/server/services/kpi.service";
import { scoreHistory } from "@/server/services/score.service";

export const instant = false;

export default async function KpiDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const actor = await getCurrentActor();
  if (!actor) {
    redirect("/login");
  }
  const { id } = await params;
  const loaded = await loadKpi(actor, id);
  if (!loaded) {
    notFound();
  }
  const { kpi, history } = loaded;
  const latest = history.at(-1);
  const rows = history.map((row) => ({ ...row, id: row.cycleKey }));
  return (
    <section className={uiTokens.page}>
      <BackLink href="/kpis">Back to KPIs</BackLink>
      <PageHeader
        title={kpi.name}
        description={`Personal target ${kpi.personalTarget ?? kpi.target} ${kpi.unit}. Threshold ${kpi.thresholdPct}% is for display. Read-only.`}
        actions={<StatusBadge status={latest?.status ?? null} />}
      />
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <SectionHeading>Trend</SectionHeading>
          <KpiTrendChart points={history} thresholdPct={kpi.thresholdPct} />
        </Card>
        <Card>
          <SectionHeading>Linked courses</SectionHeading>
          {kpi.courses.length === 0 ? (
            <EmptyState title="No linked courses" description="No courses are linked to this KPI." />
          ) : (
            <ul className="space-y-2 text-sm">
              {kpi.courses.map((course) => (
                <li key={course.id} className="flex flex-wrap items-center gap-2">
                  {course.status === "PUBLISHED" ? (
                    <Link className={uiTokens.link} href={`/library/${course.id}`}>
                      {course.title}
                    </Link>
                  ) : (
                    course.title
                  )}
                  <span className="text-muted-foreground">({course.courseCode})</span>
                  <StatusBadge status={course.status} />
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
      <div className="space-y-3">
        <SectionHeading>History</SectionHeading>
        <DataTable
          caption="KPI score history"
          rows={rows}
          emptyTitle="No results yet"
          emptyDescription="Scores for this KPI appear here after they are recorded."
          columns={[
            { key: "cycle", header: kpi.frequency === "QUARTERLY" ? "Quarter" : "Month", cell: (row) => row.cycleKey },
            { key: "value", header: "Actual", cell: (row) => row.value },
            { key: "target", header: "Personal target", cell: (row) => row.target },
            { key: "achievement", header: "Achievement", cell: (row) => `${row.achievementPct}%` },
            { key: "met", header: "Met", cell: (row) => (row.achievementPct >= 100 ? "Met" : "Not met") },
            { key: "status", header: "Status", cell: (row) => <StatusBadge status={row.status} /> },
            {
              key: "reason",
              header: "Reason",
              cell: (row) => (row.reason ? <ReasonText reason={row.reason} /> : null),
            },
          ]}
        />
      </div>
    </section>
  );
}

async function loadKpi(actor: NonNullable<Awaited<ReturnType<typeof getCurrentActor>>>, id: string) {
  try {
    const kpi = await getKpi(actor, id);
    const history = await scoreHistory(actor, actor.id, id);
    return { kpi, history };
  } catch (error) {
    if (error instanceof AppError && (error.code === "NOT_FOUND" || error.code === "FORBIDDEN")) {
      return null;
    }
    throw error;
  }
}
