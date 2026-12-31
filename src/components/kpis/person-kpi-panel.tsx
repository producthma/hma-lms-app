"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { KpiTrendChart } from "@/components/charts/kpi-trend-chart";
import { ReasonText } from "@/components/kpis/reason-text";
import { Card } from "@/components/shared/card-grid";
import { DataTable } from "@/components/shared/data-table";
import { EmptyState } from "@/components/shared/empty-state";
import { NativeSelect } from "@/components/shared/native-select";
import { SectionHeading } from "@/components/shared/section-heading";
import { StatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type MonthRow = {
  id: string;
  cycleKey: string;
  value: number;
  personalTarget: number;
  achievementPct: number;
  status: string;
  met: boolean;
  reason: string | null;
};

type PersonKpi = {
  assignmentId: string;
  kpiId: string;
  name: string;
  unit: string;
  frequency: string;
  personalTarget: number;
  thresholdPct: number;
  months: MonthRow[];
};

export function PersonKpiPanel({
  userId,
  canEdit,
  kpis,
  availableKpis,
}: {
  userId: string;
  canEdit: boolean;
  kpis: PersonKpi[];
  availableKpis: { id: string; name: string; unit: string; target: number }[];
}) {
  const router = useRouter();
  const [kpiId, setKpiId] = useState(availableKpis[0]?.id ?? "");
  const [target, setTarget] = useState(String(availableKpis[0]?.target ?? ""));
  const [message, setMessage] = useState("");
  const [pending, setPending] = useState(false);

  async function assign() {
    setPending(true);
    setMessage("");
    const response = await fetch(`/api/users/${userId}/kpis`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ kpiId, personalTarget: Number(target) }),
    });
    const body = (await response.json()) as { error?: { message: string } };
    setPending(false);
    if (!response.ok) {
      setMessage(body.error?.message ?? "Could not assign the KPI");
      return;
    }
    setMessage("KPI assigned.");
    router.refresh();
  }

  async function saveTarget(kpi: PersonKpi, personalTarget: number) {
    setPending(true);
    setMessage("");
    const response = await fetch(`/api/users/${userId}/kpis/${kpi.kpiId}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ personalTarget }),
    });
    const body = (await response.json()) as { error?: { message: string } };
    setPending(false);
    if (!response.ok) {
      setMessage(body.error?.message ?? "Could not update the target");
      return;
    }
    setMessage("Personal target saved. Past scores stay unchanged.");
    router.refresh();
  }

  async function endKpi(kpi: PersonKpi) {
    setPending(true);
    setMessage("");
    const response = await fetch(`/api/users/${userId}/kpis/${kpi.kpiId}`, { method: "DELETE" });
    const body = (await response.json()) as { error?: { message: string } };
    setPending(false);
    if (!response.ok) {
      setMessage(body.error?.message ?? "Could not remove the KPI");
      return;
    }
    setMessage("KPI ended. Scores stay.");
    router.refresh();
  }

  return (
    <div className="min-w-0 space-y-6">
      {canEdit ? (
        <Card>
          <SectionHeading>Assign a KPI</SectionHeading>
          {availableKpis.length === 0 ? (
            <EmptyState title="No KPIs left to assign" description="Every active department KPI is already assigned." />
          ) : (
            <div className="flex flex-wrap items-end gap-2">
              <div className="space-y-1">
                <Label htmlFor="person-kpi">KPI</Label>
                <NativeSelect
                  id="person-kpi"
                  value={kpiId}
                  onChange={(event) => {
                    const next = event.target.value;
                    setKpiId(next);
                    const match = availableKpis.find((kpi) => kpi.id === next);
                    if (match) {
                      setTarget(String(match.target));
                    }
                  }}
                >
                  {availableKpis.map((kpi) => (
                    <option key={kpi.id} value={kpi.id}>
                      {kpi.name}
                    </option>
                  ))}
                </NativeSelect>
              </div>
              <div className="space-y-1">
                <Label htmlFor="person-target">Personal target</Label>
                <Input id="person-target" value={target} onChange={(event) => setTarget(event.target.value)} />
              </div>
              <Button type="button" disabled={pending} onClick={() => void assign()}>
                Assign KPI
              </Button>
            </div>
          )}
          {message ? <p className="mt-2 text-sm">{message}</p> : null}
        </Card>
      ) : null}
      {kpis.length === 0 ? (
        <EmptyState title="No KPIs assigned" description="Assign a department KPI to start tracking." />
      ) : (
        kpis.map((kpi) => (
          <Card key={kpi.kpiId}>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <SectionHeading>
                {kpi.name} · target {kpi.personalTarget} {kpi.unit}
              </SectionHeading>
              {canEdit ? (
                <div className="flex flex-wrap items-end gap-2">
                  <TargetEditor
                    disabled={pending}
                    initial={kpi.personalTarget}
                    onSave={(value) => void saveTarget(kpi, value)}
                  />
                  <Button type="button" variant="secondary" disabled={pending} onClick={() => void endKpi(kpi)}>
                    Remove KPI
                  </Button>
                </div>
              ) : null}
            </div>
            <KpiTrendChart
              points={kpi.months.map((row) => ({ cycleKey: row.cycleKey, achievementPct: row.achievementPct }))}
              thresholdPct={kpi.thresholdPct}
            />
            <div className="mt-4">
              <DataTable
                caption={`${kpi.name} by ${kpi.frequency === "QUARTERLY" ? "quarter" : "month"}`}
                rows={kpi.months}
                emptyTitle="No results yet"
                emptyDescription="Confirmed results appear here by cycle."
                columns={[
                  { key: "cycle", header: kpi.frequency === "QUARTERLY" ? "Quarter" : "Month", cell: (row) => row.cycleKey },
                  { key: "value", header: "Actual", cell: (row) => row.value },
                  { key: "target", header: "Personal target", cell: (row) => row.personalTarget },
                  { key: "achievement", header: "Achievement", cell: (row) => `${row.achievementPct}%` },
                  { key: "met", header: "Met", cell: (row) => (row.met ? "Met" : "Not met") },
                  { key: "status", header: "Status", cell: (row) => <StatusBadge status={row.status} /> },
                  {
                    key: "reason",
                    header: "Reason",
                    cell: (row) => (row.reason ? <ReasonText reason={row.reason} /> : null),
                  },
                ]}
              />
            </div>
          </Card>
        ))
      )}
    </div>
  );
}

function TargetEditor({
  initial,
  disabled,
  onSave,
}: {
  initial: number;
  disabled: boolean;
  onSave: (value: number) => void;
}) {
  const [value, setValue] = useState(String(initial));
  return (
    <div className="flex items-end gap-2">
      <Input aria-label="Personal target" className="w-28" value={value} onChange={(event) => setValue(event.target.value)} />
      <Button type="button" variant="secondary" disabled={disabled} onClick={() => onSave(Number(value))}>
        Save target
      </Button>
    </div>
  );
}
