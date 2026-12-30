"use client";

import Link from "next/link";
import { Suspense } from "react";

import { EmptyState } from "@/components/shared/empty-state";
import { GridOrientationToggle, useGridOrientation } from "@/components/shared/grid-orientation-toggle";
import { StatusBadge } from "@/components/shared/status-badge";
import { Card, CardGrid, CardTitle } from "@/components/shared/card-grid";
import { uiTokens } from "@/lib/ui-tokens";
import { kpiMetaCaption, type GridOrientation } from "@/lib/wide-grid";

export type HeatmapKpi = { id: string; name: string; unit?: string; target?: number };
export type HeatmapCell = { status: string; achievementPct: number } | null;
export type HeatmapRow = { user: { id: string; name: string }; cells: HeatmapCell[] };

export function Heatmap({
  kpis,
  rows,
}: {
  kpis: HeatmapKpi[];
  rows: HeatmapRow[];
}) {
  if (rows.length === 0) {
    return <EmptyState title="No team scores yet" description="Heatmap cells appear after scores are recorded." />;
  }
  return (
    <Suspense fallback={<HeatmapView kpis={kpis} rows={rows} orientation="kpis" onOrientation={() => undefined} />}>
      <HeatmapInteractive kpis={kpis} rows={rows} />
    </Suspense>
  );
}

function HeatmapInteractive({ kpis, rows }: { kpis: HeatmapKpi[]; rows: HeatmapRow[] }) {
  const [orientation, setOrientation] = useGridOrientation("team-heatmap");
  return <HeatmapView kpis={kpis} rows={rows} orientation={orientation} onOrientation={setOrientation} />;
}

function HeatmapView({
  kpis,
  rows,
  orientation,
  onOrientation,
}: {
  kpis: HeatmapKpi[];
  rows: HeatmapRow[];
  orientation: GridOrientation;
  onOrientation: (next: GridOrientation) => void;
}) {
  return (
    <div className="space-y-3">
      <GridOrientationToggle orientation={orientation} onChange={onOrientation} />
      <div className="md:hidden">
        <CardGrid>
          {rows.map((row) => (
            <Card key={row.user.id}>
              <CardTitle>
                <Link className={uiTokens.link} href={`/manager/team/${row.user.id}`}>
                  {row.user.name}
                </Link>
              </CardTitle>
              <ul className="space-y-2 text-sm">
                {kpis.map((kpi, index) => (
                  <li key={kpi.id} className="flex items-start justify-between gap-3">
                    <KpiLabel kpi={kpi} />
                    <HeatmapValue cell={row.cells[index] ?? null} />
                  </li>
                ))}
              </ul>
            </Card>
          ))}
        </CardGrid>
      </div>
      <div className={`${uiTokens.radius} hidden max-h-[70vh] overflow-auto border bg-card md:block`}>
        <table className="w-full min-w-[40rem] caption-bottom text-sm tabular-nums">
          <caption className="sr-only">Team KPI heatmap</caption>
          {orientation === "kpis" ? (
            <KpiRowsTable kpis={kpis} rows={rows} />
          ) : (
            <PeopleRowsTable kpis={kpis} rows={rows} />
          )}
        </table>
      </div>
    </div>
  );
}

function KpiRowsTable({ kpis, rows }: { kpis: HeatmapKpi[]; rows: HeatmapRow[] }) {
  return (
    <>
      <thead className="sticky top-0 z-20 bg-tint">
        <tr className="border-b">
          <th scope="col" className={`${uiTokens.tableCell} sticky left-0 z-30 min-w-56 bg-tint text-left font-medium`}>
            KPI
          </th>
          {rows.map((row) => (
            <th key={row.user.id} scope="col" className={`${uiTokens.tableCell} min-w-28 text-left font-medium`}>
              <Link className={uiTokens.link} href={`/manager/team/${row.user.id}`}>
                {row.user.name}
              </Link>
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {kpis.map((kpi, kpiIndex) => (
          <tr key={kpi.id} className="border-b last:border-0">
            <th scope="row" className={`${uiTokens.tableCell} sticky left-0 z-10 h-auto min-w-56 bg-card py-3 text-left font-medium`}>
              <KpiLabel kpi={kpi} />
            </th>
            {rows.map((row) => (
              <td key={row.user.id} className={uiTokens.tableCell}>
                <HeatmapValue cell={row.cells[kpiIndex] ?? null} />
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </>
  );
}

function PeopleRowsTable({ kpis, rows }: { kpis: HeatmapKpi[]; rows: HeatmapRow[] }) {
  return (
    <>
      <thead className="sticky top-0 z-20 bg-tint">
        <tr className="border-b">
          <th scope="col" className={`${uiTokens.tableCell} sticky left-0 z-30 min-w-40 bg-tint text-left font-medium`}>
            Employee
          </th>
          {kpis.map((kpi) => (
            <th key={kpi.id} scope="col" className={`${uiTokens.tableCell} min-w-36 text-left font-medium`}>
              <KpiLabel kpi={kpi} />
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.user.id} className="border-b last:border-0">
            <th scope="row" className={`${uiTokens.tableCell} sticky left-0 z-10 min-w-40 bg-card text-left font-medium`}>
              <Link className={uiTokens.link} href={`/manager/team/${row.user.id}`}>
                {row.user.name}
              </Link>
            </th>
            {row.cells.map((cell, index) => (
              <td key={kpis[index]?.id ?? index} className={uiTokens.tableCell}>
                <HeatmapValue cell={cell} />
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </>
  );
}

function KpiLabel({ kpi }: { kpi: HeatmapKpi }) {
  const caption = kpiMetaCaption(kpi.unit, kpi.target);
  return (
    <span className="block whitespace-normal">
      <span className="block">{kpi.name}</span>
      {caption ? <span className="mt-0.5 block text-xs font-normal text-muted-foreground">{caption}</span> : null}
    </span>
  );
}

function HeatmapValue({ cell }: { cell: HeatmapCell }) {
  if (!cell) {
    return (
      <span className="text-muted-foreground" title="No score yet" aria-label="No score yet">
        —
      </span>
    );
  }
  return (
    <span className="inline-flex flex-wrap items-center gap-1">
      <StatusBadge status={cell.status} />
      <span>{cell.achievementPct}%</span>
    </span>
  );
}
