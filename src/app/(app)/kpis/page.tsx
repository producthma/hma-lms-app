import { redirect } from "next/navigation";

import { KpisBrowser } from "@/components/kpis/kpis-browser";
import { PageHeader } from "@/components/shared/page-header";
import { parseListView, uiTokens } from "@/lib/ui-tokens";
import { getCurrentActor } from "@/server/auth/currentUser";
import { listKpis } from "@/server/services/kpi.service";

export const instant = false;

export default async function KpisPage({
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
  const kpis = await listKpis(actor, { status: "ACTIVE" });
  return (
    <section className={uiTokens.page}>
      <PageHeader
        title="My KPIs"
        description="Managers and admins maintain KPI definitions. Results stay read-only, and the next sheet sync can still overwrite a definition."
      />
      <KpisBrowser
        view={view}
        listId="my-kpis"
        showStatus={false}
        kpis={kpis.map((kpi) => ({
          id: kpi.id,
          name: kpi.name,
          targetLabel: `${kpi.target} ${kpi.unit}`,
          thresholdLabel: `${kpi.thresholdPct}%`,
          frequency: kpi.frequency,
          href: `/kpis/${kpi.id}`,
        }))}
      />
    </section>
  );
}

function text(value: string | string[] | undefined): string {
  return Array.isArray(value) ? value[0] ?? "" : value ?? "";
}
