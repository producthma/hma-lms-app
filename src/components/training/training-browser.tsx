"use client";

import Link from "next/link";
import { Suspense } from "react";

import { GraduationCap } from "lucide-react";

import { Card, CardGrid, CardTitle } from "@/components/shared/card-grid";
import { DataTable } from "@/components/shared/data-table";
import { IconTile } from "@/components/shared/icon-tile";
import { ProgressBar } from "@/components/shared/progress-bar";
import { SectionHeading } from "@/components/shared/section-heading";
import { StatusBadge } from "@/components/shared/status-badge";
import { ViewToggle } from "@/components/shared/view-toggle";
import { uiTokens, type ListView } from "@/lib/ui-tokens";

export type TrainingRow = {
  id: string;
  title: string;
  status: string;
  source: string;
  kpiName: string | null;
  progressPct: number;
  isOverdue: boolean;
  isLate: boolean;
  bestScorePct: number | null;
};

export function TrainingBrowser({
  rows,
  view,
}: {
  rows: TrainingRow[];
  view: ListView;
}) {
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <SectionHeading>Assignments</SectionHeading>
        <Suspense fallback={null}>
          <ViewToggle listId="training" view={view} />
        </Suspense>
      </div>
      {view === "table" ? (
        <DataTable
          caption="My training"
          rows={rows}
          emptyTitle="You have no training yet."
          emptyDescription="The library is open for self-enrolment."
          columns={[
            {
              key: "title",
              header: "Course",
              cell: (row) => (
                <Link className={uiTokens.link} href={`/training/${row.id}`}>
                  {row.title}
                </Link>
              ),
            },
            {
              key: "status",
              header: "Status",
              cell: (row) => (
                <span className="flex flex-wrap gap-1">
                  <StatusBadge status={row.status} />
                  {row.isOverdue ? <StatusBadge status="OVERDUE" /> : null}
                  {row.isLate ? <StatusBadge status="LATE" /> : null}
                </span>
              ),
            },
            { key: "source", header: "Source", cell: (row) => sourceLabel(row.source) },
            { key: "kpi", header: "KPI", cell: (row) => row.kpiName ?? "—" },
            { key: "progress", header: "Progress", cell: (row) => `${row.progressPct}% viewed` },
            {
              key: "score",
              header: "Best score",
              cell: (row) => (row.bestScorePct != null ? `${row.bestScorePct}%` : "—"),
            },
          ]}
        />
      ) : rows.length === 0 ? (
        <DataTable
          caption="My training"
          rows={[]}
          emptyTitle="You have no training yet."
          emptyDescription="The library is open for self-enrolment."
          columns={[]}
        />
      ) : (
        <CardGrid>
          {rows.map((row) => (
            <Card key={row.id}>
              <div className="flex items-start gap-3">
                <IconTile icon={GraduationCap} />
                <div className="min-w-0 space-y-2">
                  <CardTitle>
                    <Link className={uiTokens.link} href={`/training/${row.id}`}>
                      {row.title}
                    </Link>
                  </CardTitle>
                  <div className="flex flex-wrap gap-1">
                    <StatusBadge status={row.status} />
                    {row.isOverdue ? <StatusBadge status="OVERDUE" /> : null}
                    {row.isLate ? <StatusBadge status="LATE" /> : null}
                  </div>
                  <ProgressBar value={row.progressPct} label={`${row.title} progress`} />
                  <p className="text-sm text-muted-foreground">
                    {sourceLabel(row.source)} · KPI {row.kpiName ?? "—"} · Best {row.bestScorePct != null ? `${row.bestScorePct}%` : "—"}
                  </p>
                </div>
              </div>
            </Card>
          ))}
        </CardGrid>
      )}
    </div>
  );
}

function sourceLabel(source: string) {
  if (source === "KPI_AUTO") {
    return "Assigned for KPI";
  }
  if (source === "MANAGER") {
    return "Assigned by manager";
  }
  return "Self-enrolled";
}
