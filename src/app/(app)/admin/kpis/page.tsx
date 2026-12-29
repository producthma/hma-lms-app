import { redirect } from "next/navigation";

import { KpiCreateForm } from "@/components/kpis/kpi-forms";
import { KpiSyncBanner } from "@/components/kpis/kpi-sync-banner";
import { KpisBrowser } from "@/components/kpis/kpis-browser";
import { NativeSelect } from "@/components/shared/native-select";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { syncedAtDescription } from "@/lib/synced-at";
import { parseListView, uiTokens } from "@/lib/ui-tokens";
import { getCurrentActor } from "@/server/auth/currentUser";
import { listKpiEditOptions, listKpis } from "@/server/services/kpi.service";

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
  const departmentId = text(params.departmentId);
  const [kpis, options] = await Promise.all([listKpis(actor, {}), listKpiEditOptions(actor)]);
  const departments = options.departments;
  const visible = departmentId ? kpis.filter((kpi) => kpi.department.id === departmentId) : kpis;
  return (
    <section className={uiTokens.page}>
      <PageHeader title="KPIs" description={await syncedAtDescription()} />
      <KpiSyncBanner />
      <KpiCreateForm departments={departments} />
      <form method="get" className="flex flex-wrap items-end gap-2">
        <input type="hidden" name="view" value={view} />
        <div className="space-y-1">
          <label className="text-sm" htmlFor="kpi-department">Department</label>
          <NativeSelect id="kpi-department" className="w-auto" name="departmentId" defaultValue={departmentId}>
            <option value="">All departments</option>
            {departments.map((department) => (
              <option key={department.id} value={department.id}>{department.name}</option>
            ))}
          </NativeSelect>
        </div>
        <Button type="submit" variant="primary">Filter</Button>
      </form>
      <KpisBrowser
        view={view}
        listId="admin-kpis"
        showStatus
        showDepartment
        emptyTitle="No KPI definitions yet."
        kpis={visible.map((kpi) => ({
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
