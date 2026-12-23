"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { uiTokens } from "@/lib/ui-tokens";

export function ReleaseChrome({
  version,
  staging,
  maintenanceMessage,
  showWhatsNew,
  notes,
}: {
  version: string;
  staging: boolean;
  maintenanceMessage: string;
  showWhatsNew: boolean;
  notes: string[];
}) {
  const [updateAvailable, setUpdateAvailable] = useState(false);
  const [open, setOpen] = useState(showWhatsNew);

  useEffect(() => {
    const timer = window.setInterval(() => {
      void fetch("/api/health")
        .then((response) => response.json())
        .then((body: { data?: { version?: string } }) => {
          if (body.data?.version && body.data.version !== version) {
            setUpdateAvailable(true);
          }
        })
        .catch(() => undefined);
    }, 180_000);
    return () => window.clearInterval(timer);
  }, [version]);

  async function dismiss() {
    await fetch("/api/me/seen-version", { method: "POST" });
    setOpen(false);
  }

  return (
    <>
      {staging ? <p className="bg-amber-100 px-4 py-2 text-sm" role="status">STAGING</p> : null}
      {maintenanceMessage ? <p className="bg-muted px-4 py-2 text-sm" role="status">{maintenanceMessage}</p> : null}
      {updateAvailable ? (
        <p className="bg-muted px-4 py-2 text-sm" role="status">A new version is available, refresh when you&apos;re ready.</p>
      ) : null}
      {open ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" role="dialog" aria-labelledby="whats-new-title">
          <div className={`${uiTokens.card} w-full max-w-md shadow`}>
            <h2 id="whats-new-title" className={uiTokens.h2}>What&apos;s new in {version}</h2>
            <ul className="mt-2 list-disc pl-5 text-sm">
              {notes.map((note) => (
                <li key={note}>{note}</li>
              ))}
            </ul>
            <Button className="mt-4" type="button" variant="secondary" onClick={() => void dismiss()}>
              Dismiss
            </Button>
          </div>
        </div>
      ) : null}
    </>
  );
}

export function VersionFooter({ version }: { version: string }) {
  return (
    <footer className="border-t px-4 py-3 text-sm text-muted-foreground">
      Version {version}. <Link className={uiTokens.link} href="/whats-new">What&apos;s new</Link>
    </footer>
  );
}
