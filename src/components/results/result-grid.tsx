"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export type ResultGridKpi = { id: string; name: string; unit: string; frequency: string };
export type ResultGridRow = {
  user: { id: string; name: string; email: string };
  cells: {
    kpiId: string;
    excluded: boolean;
    confirmed: { id: string; value: number; achievementPct: number; status: string } | null;
    draft: { value: number; note: string | null } | null;
  }[];
};

export function ResultGrid({
  departmentId,
  cycleKey,
  kpis,
  rows,
}: {
  departmentId: string;
  cycleKey: string;
  kpis: ResultGridKpi[];
  rows: ResultGridRow[];
}) {
  const router = useRouter();
  const initial = useMemo(() => {
    const values: Record<string, string> = {};
    for (const row of rows) {
      for (const cell of row.cells) {
        const key = `${row.user.id}:${cell.kpiId}`;
        values[key] = cell.confirmed ? String(cell.confirmed.value) : cell.draft ? String(cell.draft.value) : "";
      }
    }
    return values;
  }, [rows]);
  const [values, setValues] = useState(initial);
  const [message, setMessage] = useState("");
  const [pending, setPending] = useState(false);

  async function save(confirm: boolean) {
    setPending(true);
    setMessage("");
    const entries = rows.flatMap((row) =>
      row.cells.flatMap((cell) => {
        const raw = values[`${row.user.id}:${cell.kpiId}`]?.trim() ?? "";
        if (!raw || cell.excluded) {
          return [];
        }
        if (!confirm && cell.confirmed) {
          return [];
        }
        return [{ userId: row.user.id, kpiId: cell.kpiId, cycleKey, value: Number(raw) }];
      }),
    );
    if (entries.length === 0) {
      setPending(false);
      setMessage(confirm ? "Enter at least one raw value to confirm." : "Enter at least one draft value.");
      return;
    }
    const response = await fetch("/api/results/grid", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ departmentId, cycleKey, confirm, entries }),
    });
    const body = (await response.json()) as { error?: { message: string } };
    setPending(false);
    if (!response.ok) {
      setMessage(body.error?.message ?? "Could not save the results");
      return;
    }
    setMessage(confirm ? "Results confirmed." : "Drafts saved. They do not score until confirmed.");
    router.refresh();
  }

  if (rows.length === 0 || kpis.length === 0) {
    return <p className="text-sm">No team members or active KPIs for this cycle.</p>;
  }

  return (
    <div className="space-y-3">
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr>
              <th className="p-2 text-left">Employee</th>
              {kpis.map((kpi) => (
                <th key={kpi.id} className="p-2 text-left">
                  {kpi.name} ({kpi.unit})
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.user.id}>
                <td className="p-2">{row.user.name}</td>
                {row.cells.map((cell) => {
                  const key = `${row.user.id}:${cell.kpiId}`;
                  return (
                    <td key={cell.kpiId} className="p-2">
                      {cell.excluded ? (
                        <span>Excluded</span>
                      ) : (
                        <div className="space-y-1">
                          <Input
                            aria-label={`${row.user.name} ${kpis.find((kpi) => kpi.id === cell.kpiId)?.name ?? "KPI"}`}
                            value={values[key] ?? ""}
                            onChange={(event) => setValues((current) => ({ ...current, [key]: event.target.value }))}
                          />
                          <p className="text-xs text-muted-foreground">
                            {cell.confirmed
                              ? `Confirmed ${cell.confirmed.achievementPct}% ${cell.confirmed.status}`
                              : cell.draft
                                ? "Draft"
                                : "No result"}
                          </p>
                        </div>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="secondary" disabled={pending} onClick={() => void save(false)}>
          Save drafts
        </Button>
        <Button type="button" disabled={pending} onClick={() => void save(true)}>
          Confirm results
        </Button>
      </div>
      {message ? <p className="text-sm">{message}</p> : null}
    </div>
  );
}
