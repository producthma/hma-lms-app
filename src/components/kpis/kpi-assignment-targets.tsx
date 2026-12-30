"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";

import { Card } from "@/components/shared/card-grid";
import { DataTable } from "@/components/shared/data-table";
import { EmptyState } from "@/components/shared/empty-state";
import { SectionHeading } from "@/components/shared/section-heading";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export type KpiAssignmentTargetRow = {
  id: string;
  userId: string;
  name: string;
  personalTarget: number;
  canEdit: boolean;
};

export function KpiAssignmentTargets({
  kpiId,
  unit,
  assignments,
  bulkScope,
}: {
  kpiId: string;
  unit: string;
  assignments: KpiAssignmentTargetRow[];
  bulkScope: "everyone" | "team";
}) {
  const router = useRouter();
  const [bulkTarget, setBulkTarget] = useState("");
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [message, setMessage] = useState("");
  const [pending, setPending] = useState(false);

  const parsedBulk = Number(bulkTarget);
  const changeCount = useMemo(() => {
    if (!Number.isFinite(parsedBulk) || parsedBulk <= 0) {
      return 0;
    }
    return assignments.filter((row) => row.canEdit && row.personalTarget !== parsedBulk).length;
  }, [assignments, parsedBulk]);

  async function saveRow(row: KpiAssignmentTargetRow, personalTarget: number) {
    setPending(true);
    setMessage("");
    const response = await fetch(`/api/users/${row.userId}/kpis/${kpiId}`, {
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

  async function applyBulk() {
    setPending(true);
    setMessage("");
    const response = await fetch(`/api/kpis/${kpiId}/personal-targets`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ personalTarget: parsedBulk }),
    });
    const body = (await response.json()) as { data?: { changed: number }; error?: { message: string } };
    setPending(false);
    setConfirmOpen(false);
    if (!response.ok) {
      setMessage(body.error?.message ?? "Could not update personal targets");
      return;
    }
    setMessage(
      body.data?.changed === 1
        ? "Updated 1 personal target. Past scores stay unchanged."
        : `Updated ${body.data?.changed ?? 0} personal targets. Past scores stay unchanged.`,
    );
    router.refresh();
  }

  const scopeLabel = bulkScope === "team" ? "on your team" : "assigned this KPI";

  return (
    <Card>
      <SectionHeading>Personal assignments</SectionHeading>
      <p className="text-sm text-muted-foreground">
        Each person keeps their own target. Changing the default target above does not change these values.
      </p>
      {assignments.some((row) => row.canEdit) ? (
        <div className="flex flex-wrap items-end gap-2">
          <div className="space-y-1">
            <Label htmlFor="kpi-bulk-target">Set everyone&apos;s target to ...</Label>
            <Input
              id="kpi-bulk-target"
              inputMode="decimal"
              value={bulkTarget}
              onChange={(event) => setBulkTarget(event.target.value)}
            />
          </div>
          <Button
            type="button"
            variant="primary"
            disabled={pending || changeCount === 0}
            onClick={() => setConfirmOpen(true)}
          >
            Apply
          </Button>
        </div>
      ) : null}
      {assignments.length === 0 ? (
        <EmptyState
          title="No personal assignments"
          description="Assign this KPI on a person's page. New hires and transfers are not assigned automatically."
        />
      ) : (
        <DataTable
          compact
          caption="People assigned this KPI"
          rows={assignments}
          emptyTitle="No personal assignments"
          emptyDescription="Assign this KPI on a person's page."
          columns={[
            { key: "person", header: "Person", cell: (row) => row.name },
            {
              key: "target",
              header: "Personal target",
              cell: (row) =>
                row.canEdit ? (
                  <RowTargetEditor
                    name={row.name}
                    initial={row.personalTarget}
                    unit={unit}
                    disabled={pending}
                    onSave={(value) => void saveRow(row, value)}
                  />
                ) : (
                  <span>
                    {row.personalTarget} {unit}
                    <span className="ml-2 text-muted-foreground">Read only</span>
                  </span>
                ),
            },
          ]}
        />
      )}
      {message ? (
        <p className="text-sm" aria-live="polite">
          {message}
        </p>
      ) : null}
      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Set personal targets?</DialogTitle>
            <DialogDescription>
              This will change {changeCount} {changeCount === 1 ? "person" : "people"} {scopeLabel} to {parsedBulk}{" "}
              {unit}. Past scores stay unchanged.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="secondary" disabled={pending} onClick={() => setConfirmOpen(false)}>
              Cancel
            </Button>
            <Button type="button" variant="primary" disabled={pending} onClick={() => void applyBulk()}>
              Confirm
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}

function RowTargetEditor({
  name,
  initial,
  unit,
  disabled,
  onSave,
}: {
  name: string;
  initial: number;
  unit: string;
  disabled: boolean;
  onSave: (value: number) => void;
}) {
  const [value, setValue] = useState(String(initial));
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="sr-only">
        {initial} {unit}
      </span>
      <Input
        aria-label={`Personal target for ${name}`}
        className="w-28"
        inputMode="decimal"
        value={value}
        onChange={(event) => setValue(event.target.value)}
      />
      <Button type="button" variant="secondary" size="sm" disabled={disabled} onClick={() => onSave(Number(value))}>
        Save
      </Button>
    </div>
  );
}
