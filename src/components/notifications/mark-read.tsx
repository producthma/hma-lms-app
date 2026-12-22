"use client";

import { useRouter } from "next/navigation";

import { Button } from "@/components/ui/button";

export function MarkRead({ ids, all }: { ids?: string[]; all?: boolean }) {
  const router = useRouter();
  async function mark() {
    await fetch("/api/notifications/read", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(all ? { all: true } : { ids }),
    });
    router.refresh();
  }
  return (
    <Button type="button" variant="outline" onClick={mark}>
      {all ? "Mark all read" : "Mark read"}
    </Button>
  );
}
