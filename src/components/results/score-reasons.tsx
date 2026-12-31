"use client";

import { useRouter } from "next/navigation";
import { useMemo, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { openReasonBoxes, reasonProgress, savedReason } from "@/server/lib/scoreReasons";

export type ScoreReasonItem = {
  key: string;
  userId: string;
  kpiId: string;
  cycleKey: string;
  label: string;
  reason: string | null;
};

export function ScoreReasons({ items }: { items: ScoreReasonItem[] }) {
  const router = useRouter();
  const counterRef = useRef<HTMLParagraphElement>(null);
  const inputRefs = useRef<Record<string, HTMLInputElement | null>>({});
  const [saved, setSaved] = useState<Record<string, string>>({});
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [message, setMessage] = useState("");
  const [pendingKey, setPendingKey] = useState<string | null>(null);

  const current = useMemo(
    () =>
      items.map((item) => ({
        ...item,
        reason: saved[item.key] ?? item.reason,
      })),
    [items, saved],
  );
  const progress = reasonProgress(current);
  const open = openReasonBoxes(current);

  async function save(item: ScoreReasonItem) {
    const reason = drafts[item.key]?.trim() ?? "";
    if (!reason) {
      setMessage("Enter a reason");
      inputRefs.current[item.key]?.focus();
      return;
    }
    setPendingKey(item.key);
    setMessage("");
    const response = await fetch("/api/results/reason", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        userId: item.userId,
        kpiId: item.kpiId,
        cycleKey: item.cycleKey,
        reason,
      }),
    });
    const body = (await response.json()) as { error?: { message: string } };
    setPendingKey(null);
    if (!response.ok) {
      setMessage(body.error?.message ?? "Could not save the reason");
      return;
    }
    const nextSaved = { ...saved, [item.key]: reason };
    setSaved(nextSaved);
    const remaining = openReasonBoxes(
      items.map((row) => ({
        ...row,
        reason: nextSaved[row.key] ?? row.reason,
      })),
    );
    requestAnimationFrame(() => {
      if (remaining[0]) {
        inputRefs.current[remaining[0].key]?.focus();
      } else {
        counterRef.current?.focus();
      }
    });
    router.refresh();
  }

  if (items.length === 0) {
    return null;
  }

  return (
    <div className="mt-3 space-y-2">
      <p ref={counterRef} tabIndex={-1} className="text-sm" aria-live="polite">
        {progress.label}
      </p>
      {progress.complete ? (
        <p className="text-sm">All reasons added</p>
      ) : (
        <>
          {open.map((item) => (
            <div key={item.key} className="space-y-1">
              <label className="block text-sm" htmlFor={`score-reason-${item.key}`}>
                {item.label}
              </label>
              <div className="flex flex-wrap items-end gap-2">
                <Input
                  id={`score-reason-${item.key}`}
                  ref={(node) => {
                    inputRefs.current[item.key] = node;
                  }}
                  value={drafts[item.key] ?? ""}
                  onChange={(event) =>
                    setDrafts((currentDrafts) => ({ ...currentDrafts, [item.key]: event.target.value }))
                  }
                />
                <Button
                  type="button"
                  disabled={pendingKey === item.key}
                  onClick={() => void save(item)}
                >
                  Save reason
                </Button>
              </div>
            </div>
          ))}
          <p className="text-sm text-muted-foreground">Visible to the employee.</p>
        </>
      )}
      {message ? (
        <p className="text-sm" aria-live="polite">
          {message}
        </p>
      ) : null}
    </div>
  );
}

export function confirmedReasonItems(
  cycleKey: string,
  rows: Array<{
    user: { id: string; name: string };
    cells: Array<{
      kpiId: string;
      confirmed: { reason: string | null } | null;
    }>;
  }>,
  kpis: Array<{ id: string; name: string }>,
): ScoreReasonItem[] {
  return rows.flatMap((row) =>
    row.cells.flatMap((cell) => {
      if (!cell.confirmed) {
        return [];
      }
      const kpi = kpis.find((item) => item.id === cell.kpiId);
      return [
        {
          key: `${row.user.id}:${cell.kpiId}`,
          userId: row.user.id,
          kpiId: cell.kpiId,
          cycleKey,
          label: `${row.user.name} · ${kpi?.name ?? "KPI"}`,
          reason: savedReason(cell.confirmed.reason),
        },
      ];
    }),
  );
}
