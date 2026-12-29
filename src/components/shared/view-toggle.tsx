"use client";

import { useEffect } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

import { Button } from "@/components/ui/button";
import {
  parseListView,
  readStoredListView,
  writeStoredListView,
  type ListView,
} from "@/lib/ui-tokens";

export function ViewToggle({
  listId,
  view,
}: {
  listId: string;
  view: ListView;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  useEffect(() => {
    const fromUrl = parseListView(searchParams.get("view"));
    if (fromUrl) {
      writeStoredListView(listId, fromUrl);
      return;
    }
    const stored = readStoredListView(listId);
    if (!stored || stored === view) {
      return;
    }
    const next = new URLSearchParams(searchParams.toString());
    next.set("view", stored);
    router.replace(`${pathname}?${next.toString()}`);
  }, [listId, pathname, router, searchParams, view]);

  function choose(nextView: ListView) {
    writeStoredListView(listId, nextView);
    const next = new URLSearchParams(searchParams.toString());
    next.set("view", nextView);
    router.replace(`${pathname}?${next.toString()}`);
  }

  return (
    <div className="inline-flex items-center gap-1 rounded-full border border-border bg-card p-1" role="group" aria-label="List view">
      <Button
        type="button"
        size="sm"
        variant={view === "table" ? "secondary" : "ghost"}
        aria-pressed={view === "table"}
        onClick={() => choose("table")}
      >
        Table
      </Button>
      <Button
        type="button"
        size="sm"
        variant={view === "cards" ? "secondary" : "ghost"}
        aria-pressed={view === "cards"}
        onClick={() => choose("cards")}
      >
        Cards
      </Button>
    </div>
  );
}
