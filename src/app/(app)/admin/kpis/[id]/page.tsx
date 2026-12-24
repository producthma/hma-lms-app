import { notFound, redirect } from "next/navigation";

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

export default async function AdminKpiDetailPage({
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
      <BackLink href="/admin/kpis">Back to KPIs</BackLink>
      <PageHeader
        title={kpi.name}
        description={`${kpi.department.name}. Target ${kpi.target} ${kpi.unit}. Threshold ${kpi.thresholdPct}%. ${
          kpi.direction === "HIGHER_IS_BETTER" ? "Higher is better." : "Lower is better."
        } Training is considered after ${kpi.consecutiveCycles} cycle${kpi.consecutiveCycles === 1 ? "" : "s"} below threshold. Read-only.`}
      />
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <SectionHeading>Linked courses</SectionHeading>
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
          <SectionHeading>Exclusions</SectionHeading>
          {kpi.exclusions.length === 0 ? (
            <EmptyState title="No exclusions" description="No one is excluded from this KPI." />
          ) : (
            <ul className="space-y-2 text-sm">
              {kpi.exclusions.map((user) => (
                <li key={user.id}>
                  {user.name} ({user.email})
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
      <div className="space-y-3">
        <SectionHeading>Latest results by department</SectionHeading>
        <DataTable
          caption="Department KPI results"
          rows={rows}
          emptyTitle="No results yet"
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
