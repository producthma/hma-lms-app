import { redirect } from "next/navigation";

import { KpisBrowser } from "@/components/kpis/kpis-browser";
import { PageHeader } from "@/components/shared/page-header";
import { parseListView, uiTokens } from "@/lib/ui-tokens";
import { getCurrentActor } from "@/server/auth/currentUser";
import { listKpis } from "@/server/services/kpi.service";

export const instant = false;

export default async function AdminKpisPage({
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
  const kpis = await listKpis(actor, {});
  return (
    <section className={uiTokens.page}>
      <PageHeader
        title="KPIs"
        description="Definitions and results come from the Google Sheet. This page is read-only."
      />
      <KpisBrowser
        view={view}
        listId="admin-kpis"
        showStatus
        showDepartment
        emptyTitle="No KPI definitions have been synced yet."
        kpis={kpis.map((kpi) => ({
          id: kpi.id,
          name: kpi.name,
          status: kpi.status,
          departmentName: kpi.department.name,
          targetLabel: `${kpi.target} ${kpi.unit}`,
          thresholdLabel: `${kpi.thresholdPct}%`,
          frequency: kpi.frequency,
          href: `/admin/kpis/${kpi.id}`,
        }))}
      />
    </section>
  );
}

function text(value: string | string[] | undefined): string {
  return Array.isArray(value) ? value[0] ?? "" : value ?? "";
}
