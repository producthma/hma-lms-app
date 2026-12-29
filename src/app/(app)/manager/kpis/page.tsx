import { redirect } from "next/navigation";

import { KpiCreateForm } from "@/components/kpis/kpi-forms";
import { KpisBrowser } from "@/components/kpis/kpis-browser";
import { PageHeader } from "@/components/shared/page-header";
import { parseListView, uiTokens } from "@/lib/ui-tokens";
import { getCurrentActor } from "@/server/auth/currentUser";
import { listKpiEditOptions, listKpis } from "@/server/services/kpi.service";

export const instant = false;

export default async function ManagerKpisPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const actor = await getCurrentActor();
  if (!actor) {
    redirect("/login");
  }
  const params = await searchParams;
  const view = parseListView(text(params.view)) ?? "table";
  const [kpis, options] = await Promise.all([listKpis(actor, {}), listKpiEditOptions(actor)]);
  return (
    <section className={uiTokens.page}>
      <PageHeader title="Department KPIs" />
      <KpiCreateForm departments={options.departments} fixedDepartmentId={actor.departmentId ?? undefined} />
      <KpisBrowser
        view={view}
        listId="manager-kpis"
        showStatus
        kpis={kpis.map((kpi) => ({
          id: kpi.id,
          name: kpi.name,
          status: kpi.status,
          targetLabel: `${kpi.target} ${kpi.unit}`,
          thresholdLabel: `${kpi.thresholdPct}%`,
          frequency: kpi.frequency,
          href: `/manager/kpis/${kpi.id}`,
        }))}
      />
    </section>
  );
}

function text(value: string | string[] | undefined): string {
  return Array.isArray(value) ? value[0] ?? "" : value ?? "";
}
