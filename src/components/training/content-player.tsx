"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { embedTarget } from "@/lib/contentLinks";
import { Button } from "@/components/ui/button";

export function ContentPlayer({
  assignmentId,
  item,
}: {
  assignmentId: string;
  item: { id: string; title: string; type: string; url: string; viewed: boolean };
}) {
  const router = useRouter();
  const embed = embedTarget(item.url);
  const [viewed, setViewed] = useState(item.viewed);
  const [pending, setPending] = useState(false);

  async function mark() {
    setPending(true);
    const response = await fetch(`/api/assignments/${assignmentId}/contents/${item.id}/viewed`, { method: "POST" });
    setPending(false);
    if (response.ok) {
      setViewed(true);
      router.refresh();
    }
  }

  return (
    <article className="space-y-3 rounded-xl border p-4">
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-medium">
          {item.title} <span className="text-sm text-muted-foreground">({item.type})</span>
        </h2>
        <Button type="button" variant={viewed ? "secondary" : "default"} onClick={mark} disabled={pending || viewed}>
          {viewed ? "Viewed" : "Mark as viewed"}
        </Button>
      </div>
      {embed ? (
        <iframe className="aspect-video w-full rounded-lg border" src={embed.src} title={item.title} allowFullScreen />
      ) : null}
      <a className="text-sm underline" href={item.url} target="_blank" rel="noreferrer">
        {embed ? "Open in a new tab" : "Open link"}
      </a>
    </article>
  );
}
