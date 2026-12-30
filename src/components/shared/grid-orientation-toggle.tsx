"use client";

import { useEffect, useSyncExternalStore } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

import { Button } from "@/components/ui/button";
import {
  parseGridOrientation,
  readStoredGridOrientation,
  writeStoredGridOrientation,
  type GridOrientation,
} from "@/lib/wide-grid";

const listeners = new Set<() => void>();

function emitOrientationChange() {
  for (const listener of listeners) {
    listener();
  }
}

function subscribeOrientation(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useGridOrientation(gridId: string): [GridOrientation, (next: GridOrientation) => void] {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const fromUrl = parseGridOrientation(searchParams.get("rows"));
  const stored = useSyncExternalStore(
    subscribeOrientation,
    () => readStoredGridOrientation(gridId) ?? "kpis",
    () => "kpis" as const,
  );
  const orientation = fromUrl ?? stored;

  useEffect(() => {
    if (fromUrl) {
      writeStoredGridOrientation(gridId, fromUrl);
    }
  }, [fromUrl, gridId]);

  function choose(next: GridOrientation) {
    writeStoredGridOrientation(gridId, next);
    emitOrientationChange();
    const params = new URLSearchParams(searchParams.toString());
    params.set("rows", next);
    const query = params.toString();
    router.replace(query ? `${pathname}?${query}` : pathname);
  }

  return [orientation, choose];
}

export function GridOrientationToggle({
  orientation,
  onChange,
}: {
  orientation: GridOrientation;
  onChange: (next: GridOrientation) => void;
}) {
  return (
    <div className="inline-flex items-center gap-1 rounded-full border border-border bg-card p-1" role="group" aria-label="Rows: KPIs or People">
      <span className="px-2 text-xs font-medium text-muted-foreground">Rows:</span>
      <Button
        type="button"
        size="sm"
        variant={orientation === "kpis" ? "secondary" : "ghost"}
        aria-pressed={orientation === "kpis"}
        onClick={() => onChange("kpis")}
      >
        KPIs
      </Button>
      <Button
        type="button"
        size="sm"
        variant={orientation === "people" ? "secondary" : "ghost"}
        aria-pressed={orientation === "people"}
        onClick={() => onChange("people")}
      >
        People
      </Button>
    </div>
  );
}
