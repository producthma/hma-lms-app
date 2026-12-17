"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

import { Button } from "@/components/ui/button";

export function SyncNowButton() {
  const router = useRouter();
  const [message, setMessage] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [force, setForce] = useState(false);

  async function onClick() {
    setPending(true);
    setMessage(null);
    const response = await fetch("/api/sync/run", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ force }),
    });
    const body: unknown = await response.json();
    setPending(false);
    if (!response.ok) {
      setMessage("Sync could not start");
      return;
    }
    setMessage("Sync finished");
    router.refresh();
    void body;
  }

  return (
    <div className="flex flex-wrap items-center gap-3">
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={force} onChange={(event) => setForce(event.target.checked)} />
        Force past safety stops
      </label>
      <Button type="button" onClick={onClick} disabled={pending}>
        {pending ? "Syncing…" : "Sync now"}
      </Button>
      {message ? <p role="status">{message}</p> : null}
    </div>
  );
}
