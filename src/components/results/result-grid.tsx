"use client";

import { useRouter } from "next/navigation";
import { Suspense, useMemo, useState, type KeyboardEvent } from "react";

import { confirmedReasonItems, ScoreReasons } from "@/components/results/score-reasons";
import { Card, CardGrid, CardTitle } from "@/components/shared/card-grid";
import { GridOrientationToggle, useGridOrientation } from "@/components/shared/grid-orientation-toggle";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { uiTokens } from "@/lib/ui-tokens";
import { kpiMetaCaption, neighborCell, type GridOrientation } from "@/lib/wide-grid";

export type ResultGridKpi = { id: string; name: string; unit: string; frequency: string; target?: number };
export type ResultGridRow = {
  user: { id: string; name: string; email: string };
  cells: {
    kpiId: string;
    excluded: boolean;
    confirmed: { id: string; value: number; achievementPct: number; status: string; reason: string | null } | null;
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
  const [reasons, setReasons] = useState<Record<string, string>>({});
  const [message, setMessage] = useState("");
  const [pending, setPending] = useState(false);

  async function save(confirm: boolean) {
    setPending(true);
    setMessage("");
    const entries: Array<{ userId: string; kpiId: string; cycleKey: string; value: number; reason?: string; missingReason?: boolean }> = [];
    for (const row of rows) {
      for (const cell of row.cells) {
        const raw = values[`${row.user.id}:${cell.kpiId}`]?.trim() ?? "";
        if (!raw || cell.excluded) {
          continue;
        }
        if (!confirm && cell.confirmed) {
          continue;
        }
        const reason = reasons[`${row.user.id}:${cell.kpiId}`]?.trim() ?? "";
        if (confirm && cell.confirmed && Number(raw) !== cell.confirmed.value && !reason) {
          entries.push({ userId: row.user.id, kpiId: cell.kpiId, cycleKey, value: Number(raw), missingReason: true });
          continue;
        }
        entries.push({ userId: row.user.id, kpiId: cell.kpiId, cycleKey, value: Number(raw), reason: reason || undefined });
      }
    }
    if (entries.length === 0) {
      setPending(false);
      setMessage(confirm ? "Enter at least one raw value to confirm." : "Enter at least one draft value.");
      return;
    }
    if (entries.some((entry) => entry.missingReason)) {
      setPending(false);
      setMessage("Enter a reason for each confirmed score you change.");
      return;
    }
    const response = await fetch("/api/results/grid", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        departmentId,
        cycleKey,
        confirm,
        entries: entries.map((entry) => ({
          userId: entry.userId,
          kpiId: entry.kpiId,
          cycleKey: entry.cycleKey,
          value: entry.value,
          reason: entry.reason,
        })),
      }),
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
    <Suspense
      fallback={
        <ResultGridView
          kpis={kpis}
          rows={rows}
          values={values}
          setValues={setValues}
          reasons={reasons}
          setReasons={setReasons}
          pending={pending}
          message={message}
          orientation="kpis"
          onOrientation={() => undefined}
          onSave={save}
          cycleKey={cycleKey}
        />
      }
    >
      <ResultGridInteractive
        kpis={kpis}
        rows={rows}
        values={values}
        setValues={setValues}
        reasons={reasons}
        setReasons={setReasons}
        pending={pending}
        message={message}
        onSave={save}
        cycleKey={cycleKey}
      />
    </Suspense>
  );
}

function ResultGridInteractive({
  kpis,
  rows,
  values,
  setValues,
  reasons,
  setReasons,
  pending,
  message,
  onSave,
  cycleKey,
}: {
  kpis: ResultGridKpi[];
  rows: ResultGridRow[];
  values: Record<string, string>;
  reasons: Record<string, string>;
  setReasons: (update: (current: Record<string, string>) => Record<string, string>) => void;
  setValues: (update: (current: Record<string, string>) => Record<string, string>) => void;
  pending: boolean;
  message: string;
  onSave: (confirm: boolean) => Promise<void>;
  cycleKey: string;
}) {
  const [orientation, setOrientation] = useGridOrientation("result-grid");
  return (
    <ResultGridView
      kpis={kpis}
      rows={rows}
      values={values}
      setValues={setValues}
      reasons={reasons}
      setReasons={setReasons}
      pending={pending}
      message={message}
      orientation={orientation}
      onOrientation={setOrientation}
      onSave={onSave}
      cycleKey={cycleKey}
    />
  );
}

function ResultGridView({
  kpis,
  rows,
  values,
  setValues,
  reasons,
  setReasons,
  pending,
  message,
  orientation,
  onOrientation,
  onSave,
  cycleKey,
}: {
  kpis: ResultGridKpi[];
  rows: ResultGridRow[];
  values: Record<string, string>;
  setValues: (update: (current: Record<string, string>) => Record<string, string>) => void;
  reasons: Record<string, string>;
  setReasons: (update: (current: Record<string, string>) => Record<string, string>) => void;
  pending: boolean;
  message: string;
  orientation: GridOrientation;
  onOrientation: (next: GridOrientation) => void;
  onSave: (confirm: boolean) => Promise<void>;
  cycleKey: string;
}) {
  const kpiById = useMemo(() => new Map(kpis.map((kpi) => [kpi.id, kpi])), [kpis]);
  const rowCount = orientation === "kpis" ? kpis.length : rows.length;
  const colCount = orientation === "kpis" ? rows.length : kpis.length;

  function moveFocus(event: KeyboardEvent<HTMLDivElement>, nextRowCount: number, nextColCount: number) {
    const target = event.target;
    if (!(target instanceof HTMLInputElement)) {
      return;
    }
    const row = Number(target.dataset.gridRow);
    const col = Number(target.dataset.gridCol);
    if (!Number.isInteger(row) || !Number.isInteger(col)) {
      return;
    }
    const next = neighborCell(row, col, nextRowCount, nextColCount, event.key);
    if (!next) {
      return;
    }
    event.preventDefault();
    const nextInput = event.currentTarget.querySelector<HTMLInputElement>(
      `input[data-grid-row="${next.row}"][data-grid-col="${next.col}"]:not([disabled])`,
    );
    nextInput?.focus();
  }

  return (
    <div className="space-y-3 pb-24">
      <GridOrientationToggle orientation={orientation} onChange={onOrientation} />
      <div className="md:hidden" onKeyDown={(event) => moveFocus(event, kpis.length, rows.length)}>
        <CardGrid>
          {rows.map((row, personIndex) => (
            <Card key={row.user.id}>
              <CardTitle>{row.user.name}</CardTitle>
              <ul className="space-y-3">
                {row.cells.map((cell, kpiIndex) => {
                  const kpi = kpiById.get(cell.kpiId);
                  return (
                    <li key={cell.kpiId} className="space-y-1">
                      <KpiLabel kpi={kpi} fallback={cell.kpiId} />
                      <ResultCell
                        row={row}
                        cell={cell}
                        kpi={kpi}
                        value={values[`${row.user.id}:${cell.kpiId}`] ?? ""}
                        gridRow={kpiIndex}
                        gridCol={personIndex}
                        onChange={(next) =>
                          setValues((current) => ({ ...current, [`${row.user.id}:${cell.kpiId}`]: next }))
                        }
                      />
                    </li>
                  );
                })}
              </ul>
            </Card>
          ))}
        </CardGrid>
      </div>
      <div className={`${uiTokens.radius} hidden max-h-[70vh] overflow-auto border bg-card md:block`} onKeyDown={(event) => moveFocus(event, rowCount, colCount)}>
        <table className="w-full min-w-[40rem] caption-bottom text-sm tabular-nums">
          <caption className="sr-only">KPI result entry grid</caption>
          {orientation === "kpis" ? (
            <KpiRowsTable kpis={kpis} rows={rows} values={values} setValues={setValues} kpiById={kpiById} />
          ) : (
            <PeopleRowsTable kpis={kpis} rows={rows} values={values} setValues={setValues} kpiById={kpiById} />
          )}
        </table>
      </div>
      <div className="sticky bottom-0 z-20 -mx-4 border-t bg-card/95 px-4 py-3 backdrop-blur md:-mx-8 md:px-8">
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="secondary" disabled={pending} onClick={() => void onSave(false)}>
            Save drafts
          </Button>
          <Button type="button" disabled={pending} onClick={() => void onSave(true)}>
            Confirm results
          </Button>
        </div>
        <ScoreReasons items={confirmedReasonItems(cycleKey, rows, kpis)} />
        {rows.some((row) =>
          row.cells.some((cell) => {
            if (!cell.confirmed) {
              return false;
            }
            const raw = values[`${row.user.id}:${cell.kpiId}`]?.trim() ?? "";
            return raw !== "" && Number(raw) !== cell.confirmed.value;
          }),
        ) ? (
          <div className="mt-3 space-y-2">
            <p className="text-sm">Reason for each confirmed score you change</p>
            {rows.flatMap((row) =>
              row.cells.flatMap((cell) => {
                if (!cell.confirmed) {
                  return [];
                }
                const key = `${row.user.id}:${cell.kpiId}`;
                const raw = values[key]?.trim() ?? "";
                if (!raw || Number(raw) === cell.confirmed.value) {
                  return [];
                }
                const kpi = kpis.find((item) => item.id === cell.kpiId);
                return [
                  <label key={key} className="block text-sm">
                    {row.user.name} · {kpi?.name ?? "KPI"}
                    <Input
                      className="mt-1"
                      value={reasons[key] ?? ""}
                      onChange={(event) => setReasons((current) => ({ ...current, [key]: event.target.value }))}
                    />
                  </label>,
                ];
              }),
            )}
          </div>
        ) : null}
        {message ? (
          <p className="mt-2 text-sm" aria-live="polite">
            {message}
          </p>
        ) : null}
      </div>
    </div>
  );
}

function KpiRowsTable({
  kpis,
  rows,
  values,
  setValues,
  kpiById,
}: {
  kpis: ResultGridKpi[];
  rows: ResultGridRow[];
  values: Record<string, string>;
  setValues: (update: (current: Record<string, string>) => Record<string, string>) => void;
  kpiById: Map<string, ResultGridKpi>;
}) {
  return (
    <>
      <thead className="sticky top-0 z-20 bg-tint">
        <tr className="border-b">
          <th scope="col" className={`${uiTokens.tableCell} sticky left-0 z-30 min-w-56 bg-tint text-left font-medium`}>
            KPI
          </th>
          {rows.map((row) => (
            <th key={row.user.id} scope="col" className={`${uiTokens.tableCell} min-w-36 text-left font-medium`}>
              {row.user.name}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {kpis.map((kpi, kpiIndex) => (
          <tr key={kpi.id} className="border-b last:border-0">
            <th scope="row" className={`${uiTokens.tableCell} sticky left-0 z-10 min-w-56 bg-card text-left font-medium`}>
              <KpiLabel kpi={kpi} fallback={kpi.name} />
            </th>
            {rows.map((row, personIndex) => {
              const cell = row.cells.find((item) => item.kpiId === kpi.id) ?? row.cells[kpiIndex];
              if (!cell) {
                return <td key={row.user.id} className={uiTokens.tableCell} />;
              }
              return (
                <td key={row.user.id} className={`${uiTokens.tableCell} min-w-36`}>
                  <ResultCell
                    row={row}
                    cell={cell}
                    kpi={kpiById.get(cell.kpiId) ?? kpi}
                    value={values[`${row.user.id}:${cell.kpiId}`] ?? ""}
                    gridRow={kpiIndex}
                    gridCol={personIndex}
                    onChange={(next) =>
                      setValues((current) => ({ ...current, [`${row.user.id}:${cell.kpiId}`]: next }))
                    }
                  />
                </td>
              );
            })}
          </tr>
        ))}
      </tbody>
    </>
  );
}

function PeopleRowsTable({
  kpis,
  rows,
  values,
  setValues,
  kpiById,
}: {
  kpis: ResultGridKpi[];
  rows: ResultGridRow[];
  values: Record<string, string>;
  setValues: (update: (current: Record<string, string>) => Record<string, string>) => void;
  kpiById: Map<string, ResultGridKpi>;
}) {
  return (
    <>
      <thead className="sticky top-0 z-20 bg-tint">
        <tr className="border-b">
          <th scope="col" className={`${uiTokens.tableCell} sticky left-0 z-30 min-w-40 bg-tint text-left font-medium`}>
            Employee
          </th>
          {kpis.map((kpi) => (
            <th key={kpi.id} scope="col" className={`${uiTokens.tableCell} min-w-36 text-left font-medium`}>
              <KpiLabel kpi={kpi} fallback={kpi.name} />
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row, personIndex) => (
          <tr key={row.user.id} className="border-b last:border-0">
            <th scope="row" className={`${uiTokens.tableCell} sticky left-0 z-10 min-w-40 bg-card text-left font-medium`}>
              {row.user.name}
            </th>
            {row.cells.map((cell, kpiIndex) => (
              <td key={cell.kpiId} className={`${uiTokens.tableCell} min-w-36`}>
                <ResultCell
                  row={row}
                  cell={cell}
                  kpi={kpiById.get(cell.kpiId)}
                  value={values[`${row.user.id}:${cell.kpiId}`] ?? ""}
                  gridRow={personIndex}
                  gridCol={kpiIndex}
                  onChange={(next) =>
                    setValues((current) => ({ ...current, [`${row.user.id}:${cell.kpiId}`]: next }))
                  }
                />
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </>
  );
}

function KpiLabel({ kpi, fallback }: { kpi: ResultGridKpi | undefined; fallback: string }) {
  const caption = kpi ? kpiMetaCaption(kpi.unit, kpi.target) : null;
  return (
    <span className="block whitespace-normal">
      <span className="block">{kpi?.name ?? fallback}</span>
      {caption ? <span className="mt-0.5 block text-xs font-normal text-muted-foreground">{caption}</span> : null}
    </span>
  );
}

function ResultCell({
  row,
  cell,
  kpi,
  value,
  gridRow,
  gridCol,
  onChange,
}: {
  row: ResultGridRow;
  cell: ResultGridRow["cells"][number];
  kpi: ResultGridKpi | undefined;
  value: string;
  gridRow: number;
  gridCol: number;
  onChange: (next: string) => void;
}) {
  if (cell.excluded) {
    return (
      <span className="text-muted-foreground" title="Not assigned" aria-label="Not assigned">
        —
      </span>
    );
  }
  const state = cell.confirmed ? "confirmed" : cell.draft ? "draft" : "empty";
  const stateLabel = cell.confirmed
    ? `Confirmed ${cell.confirmed.achievementPct}% ${cell.confirmed.status}`
    : cell.draft
      ? "Draft"
      : "Empty";
  return (
    <div className="flex items-center gap-1.5">
      <div className="relative min-w-24 flex-1">
        <Input
          aria-label={`${row.user.name} ${kpi?.name ?? "KPI"}`}
          className="h-9 pr-12"
          inputMode="decimal"
          placeholder="—"
          value={value}
          data-grid-row={gridRow}
          data-grid-col={gridCol}
          onChange={(event) => onChange(event.target.value)}
        />
        {kpi?.unit ? (
          <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-xs text-muted-foreground">
            {kpi.unit}
          </span>
        ) : null}
      </div>
      <span
        className={`size-2 shrink-0 rounded-full ${
          state === "confirmed" ? "bg-success-fg" : state === "draft" ? "bg-warning-fg" : "bg-muted-foreground/40"
        }`}
        title={stateLabel}
        aria-label={stateLabel}
      />
    </div>
  );
}
