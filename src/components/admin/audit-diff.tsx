"use client";

import { useState } from "react";

import { Card, CardGrid, CardTitle } from "@/components/shared/card-grid";
import { EmptyState } from "@/components/shared/empty-state";
import { ListToolbar } from "@/components/shared/list-toolbar";
import { uiTokens, type ListView } from "@/lib/ui-tokens";
import { jsonDiff } from "@/lib/jsonDiff";

type AuditRow = {
  id: string;
  action: string;
  entityType: string;
  entityId: string;
  actor: string;
  before: unknown;
  after: unknown;
  reason: string | null;
  createdAt: string;
};

export function AuditDiffTable({ rows, view }: { rows: AuditRow[]; view: ListView }) {
  const [selected, setSelected] = useState<AuditRow | null>(rows[0] ?? null);
  const diff = selected ? jsonDiff(selected.before, selected.after) : [];

  if (rows.length === 0) {
    return <EmptyState title="No audit rows match these filters." />;
  }

  return (
    <div className="space-y-4">
      <ListToolbar title="Audit rows" listId="audit-log" view={view} />
      <div className="grid gap-4 lg:grid-cols-[2fr_1fr]">
        {view === "table" ? (
          <div className={`${uiTokens.radius} overflow-x-auto border`}>
            <table className="w-full min-w-[40rem] caption-bottom text-sm tabular-nums">
              <caption className="sr-only">Audit log</caption>
              <thead className="sticky top-0 z-10 bg-background">
                <tr className="border-b">
                  <th scope="col" className={`${uiTokens.tableCell} text-left font-medium`}>When</th>
                  <th scope="col" className={`${uiTokens.tableCell} text-left font-medium`}>Action</th>
                  <th scope="col" className={`${uiTokens.tableCell} text-left font-medium`}>Entity</th>
                  <th scope="col" className={`${uiTokens.tableCell} text-left font-medium`}>Actor</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr
                    key={row.id}
                    className={`${uiTokens.tableRow} cursor-pointer border-b last:border-0 ${selected?.id === row.id ? "bg-muted" : ""}`}
                  >
                    <td className={uiTokens.tableCell}>
                      <button
                        type="button"
                        className={`${uiTokens.link} text-left`}
                        onClick={() => setSelected(row)}
                      >
                        {new Date(row.createdAt).toLocaleString()}
                      </button>
                    </td>
                    <td className={uiTokens.tableCell}>{row.action}</td>
                    <td className={uiTokens.tableCell}>{row.entityType}</td>
                    <td className={uiTokens.tableCell}>{row.actor}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <CardGrid>
            {rows.map((row) => (
              <Card key={row.id}>
                <CardTitle>
                  <button type="button" className={uiTokens.link} onClick={() => setSelected(row)}>
                    {row.action}
                  </button>
                </CardTitle>
                <p className="text-sm tabular-nums">{new Date(row.createdAt).toLocaleString()}</p>
                <p className="text-sm">{row.entityType}</p>
                <p className="text-sm text-muted-foreground">{row.actor}</p>
              </Card>
            ))}
          </CardGrid>
        )}
        <aside className={`${uiTokens.card} text-sm`}>
          <h2 className={uiTokens.h2}>Before / after</h2>
          {selected ? (
            <div className="mt-2 space-y-2">
              <p>{selected.action} on {selected.entityType}</p>
              {selected.reason ? <p>Reason: {selected.reason}</p> : null}
              {diff.length === 0 ? <p>No field changes recorded.</p> : null}
              <ul className="space-y-1">
                {diff.map((item) => (
                  <li key={item.path}>
                    <span className="font-medium">{item.path}</span>: {item.before || "—"} → {item.after || "—"}
                  </li>
                ))}
              </ul>
              <pre className="overflow-auto rounded-lg bg-muted p-2 text-xs">{JSON.stringify({ before: selected.before, after: selected.after }, null, 2)}</pre>
            </div>
          ) : (
            <p>Select a row to see the diff.</p>
          )}
        </aside>
      </div>
    </div>
  );
}
