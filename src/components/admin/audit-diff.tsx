"use client";

import { useState } from "react";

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

export function AuditDiffTable({ rows }: { rows: AuditRow[] }) {
  const [selected, setSelected] = useState<AuditRow | null>(rows[0] ?? null);
  const diff = selected ? jsonDiff(selected.before, selected.after) : [];

  return (
    <div className="grid gap-4 lg:grid-cols-[2fr_1fr]">
      <table className="w-full text-sm">
        <thead>
          <tr className="text-left">
            <th className="p-2">When</th>
            <th className="p-2">Action</th>
            <th className="p-2">Entity</th>
            <th className="p-2">Actor</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id} className="cursor-pointer border-t" onClick={() => setSelected(row)}>
              <td className="p-2">{new Date(row.createdAt).toLocaleString()}</td>
              <td className="p-2">{row.action}</td>
              <td className="p-2">{row.entityType}</td>
              <td className="p-2">{row.actor}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <aside className="rounded-md border p-3 text-sm">
        <h2 className="font-medium">Before / after</h2>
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
            <pre className="overflow-auto rounded bg-muted p-2 text-xs">{JSON.stringify({ before: selected.before, after: selected.after }, null, 2)}</pre>
          </div>
        ) : (
          <p>Select a row to see the diff.</p>
        )}
      </aside>
    </div>
  );
}
