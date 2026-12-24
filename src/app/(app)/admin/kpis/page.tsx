import { redirect } from "next/navigation";

import { KpisBrowser } from "@/components/kpis/kpis-browser";
import { NativeSelect } from "@/components/shared/native-select";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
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
  const departmentId = text(params.departmentId);
  const kpis = await listKpis(actor, {});
  const departments = uniqueDepartments(kpis.map((kpi) => kpi.department));
  const visible = departmentId ? kpis.filter((kpi) => kpi.department.id === departmentId) : kpis;
  return (
    <section className={uiTokens.page}>
      <PageHeader
        title="KPIs"
        description="Definitions and results come from the Google Sheet. This page is read-only."
      />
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
        emptyTitle="No KPI definitions have been synced yet."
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

function uniqueDepartments(departments: { id: string; name: string }[]) {
  const seen = new Map<string, string>();
  for (const department of departments) {
    seen.set(department.id, department.name);
  }
  return [...seen.entries()]
    .map(([id, name]) => ({ id, name }))
    .sort((left, right) => left.name.localeCompare(right.name));
}

function text(value: string | string[] | undefined): string {
  return Array.isArray(value) ? value[0] ?? "" : value ?? "";
}
