import { notFound, redirect } from "next/navigation";

import { KpiEditor } from "@/components/kpis/kpi-forms";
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
import { kpiTeamResults } from "@/server/services/score.service";

export const instant = false;

export default async function ManagerKpiDetailPage({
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
  const { kpi, team } = loaded;
  const rows = team.map((row) => ({
    id: row.user.id,
    name: row.user.name,
    cycleKey: row.latest?.cycleKey ?? "—",
    value: row.latest?.value ?? "—",
    achievementPct: row.latest ? `${row.latest.achievementPct}%` : "—",
    status: row.latest?.status ?? null,
  }));
  return (
    <section className={uiTokens.page}>
      <BackLink href="/manager/kpis">Back to KPIs</BackLink>
      <PageHeader
        title={kpi.name}
        description={kpi.department.name}
      />
      <KpiEditor
        kpi={{
          id: kpi.id,
          name: kpi.name,
          description: kpi.description,
          unit: kpi.unit,
          direction: kpi.direction,
          target: kpi.target,
          thresholdPct: kpi.thresholdPct,
          frequency: kpi.frequency,
          consecutiveCycles: kpi.consecutiveCycles,
          deadlineDays: kpi.deadlineDays,
          mandatory: kpi.mandatory,
          status: kpi.status,
          scoreCount: kpi.scoreCount,
        }}
      />
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <SectionHeading>Linked courses</SectionHeading>
          <p className="mb-2 text-sm text-muted-foreground">Course links are maintained by an admin.</p>
          {kpi.courses.length === 0 ? (
            <EmptyState title="No linked courses" description="No courses are linked to this KPI." />
          ) : (
            <ul className="space-y-2 text-sm">
              {kpi.courses.map((course) => (
                <li key={course.id} className="flex flex-wrap items-center gap-2">
                  <span>{course.title}</span>
                  <span className="text-muted-foreground">({course.courseCode})</span>
                  <StatusBadge status={course.status} />
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card>
          <SectionHeading>Personal assignments</SectionHeading>
          <EmptyState
            title="Assign KPIs on the person's page"
            description="Open a team member to add or remove a KPI and set their personal target. New hires are not assigned automatically."
          />
        </Card>
      </div>
      <div className="space-y-3">
        <SectionHeading>Team results</SectionHeading>
        <DataTable
          caption="Team KPI results"
          rows={rows}
          emptyTitle="No team results yet"
          emptyDescription="Scores appear here after they are recorded."
          columns={[
            { key: "name", header: "Employee", cell: (row) => row.name },
            { key: "cycle", header: "Latest cycle", cell: (row) => row.cycleKey },
            { key: "value", header: "Value", cell: (row) => row.value },
            { key: "achievement", header: "Achievement", cell: (row) => row.achievementPct },
            {
              key: "status",
              header: "Status",
              cell: (row) => <StatusBadge status={row.status} />,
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
    const team = await kpiTeamResults(actor, id);
    return { kpi, team };
  } catch (error) {
    if (error instanceof AppError && (error.code === "NOT_FOUND" || error.code === "FORBIDDEN")) {
      return null;
    }
    throw error;
  }
}
