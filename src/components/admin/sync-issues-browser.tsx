"use client";

import { Card, CardGrid, CardTitle } from "@/components/shared/card-grid";
import { DataTable } from "@/components/shared/data-table";
import { ListToolbar } from "@/components/shared/list-toolbar";
import type { ListView } from "@/lib/ui-tokens";

export type SyncIssueRow = {
  id: string;
  tab: string;
  rowNumber: string;
  rowKey: string;
  code: string;
  message: string;
};

export function SyncIssuesBrowser({
  issues,
  view,
}: {
  issues: SyncIssueRow[];
  view: ListView;
}) {
  return (
    <div className="space-y-4">
      <ListToolbar title="Issues" listId="sync-issues" view={view} />
      {view === "table" ? (
        <DataTable
          caption="Sync issues"
          rows={issues}
          emptyTitle="No issues in the latest run."
          columns={[
            { key: "tab", header: "Tab", cell: (issue) => issue.tab },
            { key: "row", header: "Row", cell: (issue) => issue.rowNumber },
            { key: "key", header: "Key", cell: (issue) => issue.rowKey },
            { key: "code", header: "Code", cell: (issue) => issue.code },
            { key: "message", header: "Message", cell: (issue) => issue.message },
          ]}
        />
      ) : issues.length === 0 ? (
        <DataTable caption="Sync issues" rows={[]} emptyTitle="No issues in the latest run." columns={[]} />
      ) : (
        <CardGrid>
          {issues.map((issue) => (
            <Card key={issue.id}>
              <CardTitle>{issue.code}</CardTitle>
              <p className="text-sm">{issue.tab} · row {issue.rowNumber} · {issue.rowKey}</p>
              <p className="text-sm text-muted-foreground">{issue.message}</p>
            </Card>
          ))}
        </CardGrid>
      )}
    </div>
  );
}
