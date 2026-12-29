import Link from "next/link";
import {
  AlarmClock,
  Award,
  BookOpen,
  CheckCircle2,
  CircleAlert,
  ClipboardList,
  Clock3,
  Eye,
  GraduationCap,
  Hourglass,
  Percent,
  Timer,
  UserCheck,
  Users,
  XCircle,
  type LucideIcon,
} from "lucide-react";

import { EmptyState } from "@/components/shared/empty-state";
import { StatCard } from "@/components/shared/stat-card";
import { StatusBadge } from "@/components/shared/status-badge";
import { uiTokens } from "@/lib/ui-tokens";

export { StatusBadge };

const statIcons: Record<string, LucideIcon> = {
  "Open training": GraduationCap,
  "Due soon": Clock3,
  Overdue: AlarmClock,
  "Active users": Users,
  "Active learners": UserCheck,
  "Completion rate": Percent,
  "On-time rate": Timer,
  "Average score": Award,
  "Library views": Eye,
  "Self-enrolled": BookOpen,
  Assigned: ClipboardList,
  "In progress": Hourglass,
  "Pending review": CircleAlert,
  Completed: CheckCircle2,
  Failed: XCircle,
};

export function StatTile({ label, value }: { label: string; value: string | number }) {
  return <StatCard label={label} value={value} icon={statIcons[label] ?? ClipboardList} />;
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
    <Link href={href} className={`${uiTokens.card} block space-y-2`}>
      <div className="flex items-center justify-between gap-2">
        <h3 className={uiTokens.h3}>{name}</h3>
        <StatusBadge status={status} />
      </div>
      <p className="text-sm tabular-nums">{latestValue ?? "—"} / {target} {unit}</p>
      <p className="text-sm text-muted-foreground tabular-nums">{achievementPct == null ? "No score yet" : `${achievementPct}%`}</p>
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
  if (rows.length === 0) {
    return <EmptyState title="No team scores yet" description="Heatmap cells appear after scores are recorded." />;
  }
  return (
    <div className={`${uiTokens.radius} overflow-x-auto border`}>
      <table className="w-full min-w-[40rem] caption-bottom text-sm tabular-nums">
        <caption className="sr-only">Team KPI heatmap</caption>
        <thead className="sticky top-0 z-10 bg-background">
          <tr className="border-b">
            <th scope="col" className={`${uiTokens.tableCell} text-left font-medium`}>Employee</th>
            {kpis.map((kpi) => (
              <th key={kpi.id} scope="col" className={`${uiTokens.tableCell} text-left font-medium`}>{kpi.name}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.user.id} className={`${uiTokens.tableRow} border-b last:border-0`}>
              <td className={uiTokens.tableCell}>
                <Link className={uiTokens.link} href={`/manager/team/${row.user.id}`}>{row.user.name}</Link>
              </td>
              {row.cells.map((cell, index) => (
                <td key={kpis[index]?.id ?? index} className={uiTokens.tableCell}>
                  {cell ? (
                    <span className="flex flex-wrap items-center gap-1">
                      <StatusBadge status={cell.status} />
                      <span>{cell.achievementPct}%</span>
                    </span>
                  ) : (
                    "No score yet"
                  )}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
