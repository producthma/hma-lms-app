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

export function KpiTrendChart({
  points,
  thresholdPct,
}: {
  points: { cycleKey: string; achievementPct: number }[];
  thresholdPct: number;
}) {
  if (points.length === 0) {
    return <p className="text-sm text-muted-foreground">No results yet for this KPI.</p>;
  }
  return (
    <div className="h-64 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={points}>
          <CartesianGrid strokeDasharray="3 3" />
          <XAxis dataKey="cycleKey" />
          <YAxis domain={[0, 200]} label={{ value: "Achievement %", angle: -90, position: "insideLeft" }} />
          <Tooltip />
          <ReferenceLine y={100} stroke="currentColor" label="Target" />
          <ReferenceLine y={thresholdPct} stroke="currentColor" strokeDasharray="4 4" label="Threshold" />
          <Line type="monotone" dataKey="achievementPct" name="Achievement %" stroke="currentColor" dot />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
