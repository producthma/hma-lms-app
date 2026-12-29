"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { Card } from "@/components/shared/card-grid";
import { Button } from "@/components/ui/button";
import { embedTarget } from "@/lib/contentLinks";
import { uiTokens } from "@/lib/ui-tokens";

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
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className={uiTokens.h2}>
          {item.title} <span className="text-sm font-normal text-muted-foreground">({item.type})</span>
        </h2>
        <Button type="button" variant={viewed ? "secondary" : "primary"} onClick={mark} disabled={pending || viewed}>
          {viewed ? "Viewed" : "Mark as viewed"}
        </Button>
      </div>
      {embed ? (
        <iframe className="aspect-video w-full rounded-[18px] border" src={embed.src} title={item.title} allowFullScreen />
      ) : null}
      <a className={uiTokens.link} href={item.url} target="_blank" rel="noreferrer">
        {embed ? "Open in a new tab" : "Open link"}
      </a>
    </Card>
  );
}
