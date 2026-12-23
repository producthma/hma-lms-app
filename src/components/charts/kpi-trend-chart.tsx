"use client";

import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { EmptyState } from "@/components/shared/empty-state";

export function KpiTrendChart({
  points,
  thresholdPct,
}: {
  points: { cycleKey: string; achievementPct: number }[];
  thresholdPct: number;
}) {
  if (points.length === 0) {
    return <EmptyState title="No results yet" description="Scores for this KPI appear here after they are recorded." />;
  }
  return (
    <div className="h-64 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={points}>
          <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" />
          <XAxis dataKey="cycleKey" stroke="var(--muted-foreground)" tick={{ fill: "var(--muted-foreground)" }} />
          <YAxis
            domain={[0, 200]}
            stroke="var(--muted-foreground)"
            tick={{ fill: "var(--muted-foreground)" }}
            label={{ value: "Achievement %", angle: -90, position: "insideLeft", fill: "var(--muted-foreground)" }}
          />
          <Tooltip
            contentStyle={{
              background: "var(--card)",
              border: "1px solid var(--border)",
              borderRadius: "var(--radius)",
              color: "var(--foreground)",
            }}
          />
          <ReferenceLine y={100} stroke="var(--chart-1)" label="Target" />
          <ReferenceLine y={thresholdPct} stroke="var(--chart-3)" strokeDasharray="4 4" label="Threshold" />
          <Line type="monotone" dataKey="achievementPct" name="Achievement %" stroke="var(--chart-2)" dot />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
