"use client";

import Link from "next/link";

import { Card, CardGrid, CardTitle } from "@/components/shared/card-grid";
import { DataTable } from "@/components/shared/data-table";
import { ListToolbar } from "@/components/shared/list-toolbar";
import { StatusBadge } from "@/components/shared/status-badge";
import { uiTokens, type ListView } from "@/lib/ui-tokens";

export type KpiListRow = {
  id: string;
  name: string;
  status?: string;
  targetLabel: string;
  thresholdLabel: string;
  frequency: string;
  href: string;
};

export function KpisBrowser({
  kpis,
  view,
  listId,
  showStatus,
}: {
  kpis: KpiListRow[];
  view: ListView;
  listId: string;
  showStatus: boolean;
}) {
  return (
    <div className="space-y-4">
      <ListToolbar title="KPIs" listId={listId} view={view} />
      {view === "table" ? (
        <DataTable
          caption="KPIs"
          rows={kpis}
          emptyTitle="Your department has no KPI results to show yet."
          columns={[
            {
              key: "name",
              header: "Name",
              cell: (kpi) => <Link href={kpi.href} className={uiTokens.link}>{kpi.name}</Link>,
            },
            ...(showStatus
              ? [{ key: "status", header: "Status", cell: (kpi: KpiListRow) => <StatusBadge status={kpi.status ?? ""} /> }]
              : []),
            { key: "target", header: "Target", cell: (kpi) => kpi.targetLabel },
            { key: "threshold", header: "Threshold", cell: (kpi) => kpi.thresholdLabel },
            { key: "frequency", header: "Frequency", cell: (kpi) => kpi.frequency },
          ]}
        />
      ) : kpis.length === 0 ? (
        <DataTable caption="KPIs" rows={[]} emptyTitle="Your department has no KPI results to show yet." columns={[]} />
      ) : (
        <CardGrid>
          {kpis.map((kpi) => (
            <Card key={kpi.id}>
              <CardTitle>
                <Link href={kpi.href} className={uiTokens.link}>{kpi.name}</Link>
              </CardTitle>
              {showStatus ? <StatusBadge status={kpi.status ?? ""} /> : null}
              <p className="text-sm tabular-nums">{kpi.targetLabel}</p>
              <p className="text-sm tabular-nums">{kpi.thresholdLabel} · {kpi.frequency}</p>
            </Card>
          ))}
        </CardGrid>
      )}
    </div>
  );
}
