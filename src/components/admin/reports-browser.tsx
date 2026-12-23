"use client";

import { Card, CardGrid, CardTitle } from "@/components/shared/card-grid";
import { DataTable } from "@/components/shared/data-table";
import { ListToolbar } from "@/components/shared/list-toolbar";
import { StatusBadge } from "@/components/shared/status-badge";
import type { ListView } from "@/lib/ui-tokens";

export type ReportPreviewRow = {
  id: string;
  cells: string[];
};

const headerLabels: Record<string, string> = {
  employee: "Employee",
  course: "Course",
  status: "Status",
  completedAt: "Completed",
  kpi: "KPI",
  cycle: "Cycle",
  achievementPct: "Achievement",
  count: "Count",
  deadline: "Due date",
  baseline: "Baseline",
  after1: "After 1",
  after2: "After 2",
  item: "Item",
  views: "Views",
};

export function ReportsBrowser({
  headers,
  rows,
  view,
}: {
  headers: string[];
  rows: ReportPreviewRow[];
  view: ListView;
}) {
  const labels = headers.map((header) => headerLabels[header] ?? header);
  return (
    <div className="space-y-4">
      <ListToolbar title="Preview" listId="reports" view={view} />
      {view === "table" ? (
        <DataTable
          caption="Report preview"
          rows={rows}
          emptyTitle="No rows for these filters."
          columns={headers.map((header, index) => ({
            key: `${header}-${index}`,
            header: labels[index] ?? header,
            cell: (row: ReportPreviewRow) => previewCell(header, row.cells[index] ?? ""),
          }))}
        />
      ) : rows.length === 0 ? (
        <DataTable caption="Report preview" rows={[]} emptyTitle="No rows for these filters." columns={[]} />
      ) : (
        <CardGrid>
          {rows.map((row) => (
            <Card key={row.id}>
              <CardTitle>{row.cells[0] || "Row"}</CardTitle>
              {headers.map((header, index) => (
                <p key={`${row.id}-${header}`} className="text-sm">
                  <span className="text-muted-foreground">{labels[index]}: </span>
                  {previewCell(header, row.cells[index] ?? "")}
                </p>
              ))}
            </Card>
          ))}
        </CardGrid>
      )}
    </div>
  );
}

function previewCell(header: string, value: string) {
  if (!value) {
    return "—";
  }
  if (header === "status") {
    return <StatusBadge status={value} />;
  }
  if (/^\d{4}-\d{2}-\d{2}T/.test(value)) {
    return value.slice(0, 10);
  }
  return value;
}
