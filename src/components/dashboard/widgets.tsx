import Link from "next/link";

export function StatusBadge({ status }: { status: string | null }) {
  const tone = status === "ON_TRACK" || status === "COMPLETED" ? "bg-green-100 text-green-800" : status === "AT_RISK" || status === "IN_PROGRESS" ? "bg-amber-100 text-amber-900" : status === "CRITICAL" || status === "FAILED" ? "bg-red-100 text-red-800" : "bg-muted text-foreground";
  return <span className={`rounded-full px-2 py-0.5 text-xs ${tone}`}>{status ?? "No score yet"}</span>;
}

export function StatTile({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="rounded-xl border p-4">
      <p className="text-sm text-muted-foreground">{label}</p>
      <p className="text-2xl font-semibold">{value}</p>
    </div>
  );
}

export function Sparkline({ values }: { values: number[] }) {
  if (values.length === 0) {
    return <span className="text-xs text-muted-foreground">No history</span>;
  }
  const max = Math.max(...values, 1);
  const points = values.map((value, index) => `${(index / Math.max(values.length - 1, 1)) * 80},${24 - (value / max) * 20}`).join(" ");
  return (
    <svg viewBox="0 0 80 24" className="h-6 w-20" aria-hidden="true">
      <polyline fill="none" stroke="currentColor" strokeWidth="2" points={points} />
    </svg>
  );
}

export function KpiCard({
  href,
  name,
  latestValue,
  target,
  unit,
  achievementPct,
  status,
  sparkline,
}: {
  href: string;
  name: string;
  latestValue: number | null;
  target: number;
  unit: string;
  achievementPct: number | null;
  status: string | null;
  sparkline: number[];
}) {
  return (
    <Link href={href} className="space-y-2 rounded-xl border p-4">
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-medium">{name}</h3>
        <StatusBadge status={status} />
      </div>
      <p className="text-sm">{latestValue ?? "—"} / {target} {unit}</p>
      <p className="text-sm text-muted-foreground">{achievementPct == null ? "No score yet" : `${achievementPct}%`}</p>
      <Sparkline values={sparkline} />
    </Link>
  );
}

export function Heatmap({
  kpis,
  rows,
}: {
  kpis: { id: string; name: string }[];
  rows: { user: { id: string; name: string }; cells: Array<{ status: string; achievementPct: number } | null> }[];
}) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr>
            <th className="p-2 text-left">Employee</th>
            {kpis.map((kpi) => <th key={kpi.id} className="p-2 text-left">{kpi.name}</th>)}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.user.id}>
              <td className="p-2"><Link className="underline" href={`/manager/team/${row.user.id}`}>{row.user.name}</Link></td>
              {row.cells.map((cell, index) => (
                <td key={kpis[index]?.id ?? index} className="p-2">
                  {cell ? <StatusBadge status={`${cell.status} ${cell.achievementPct}%`} /> : "No score yet"}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function SyncLabel({ lastSyncedAt, stale }: { lastSyncedAt: string | null; stale: boolean }) {
  return (
    <div className="space-y-1 text-sm">
      <p className="text-muted-foreground">Data last synced at {lastSyncedAt ?? "never"}.</p>
      {stale ? <p className="rounded-md bg-amber-100 px-3 py-2 text-amber-900">Sheet data is stale. The last sync is older than expected.</p> : null}
    </div>
  );
}
