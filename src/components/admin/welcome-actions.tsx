"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

import { Button } from "@/components/ui/button";

export function SendWelcomeButton({
  userIds,
  label,
}: {
  userIds?: string[];
  label: string;
}) {
  const router = useRouter();
  const [message, setMessage] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onClick() {
    setPending(true);
    setMessage(null);
    const response = await fetch("/api/users/welcome-emails/send", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(userIds ? { userIds } : {}),
    });
    const body: unknown = await response.json();
    setPending(false);
    if (!response.ok) {
      setMessage(readError(body) ?? "Could not send welcome emails");
      return;
    }
    if (isCounts(body)) {
      setMessage(`Sent ${body.data.sent}. Failed ${body.data.failed}. Skipped ${body.data.skipped}.`);
    }
    router.refresh();
  }

  return (
    <div className="space-y-1">
      <Button type="button" onClick={onClick} disabled={pending}>
        {pending ? "Sending…" : label}
      </Button>
      {message ? <p role="status">{message}</p> : null}
    </div>
  );
}

export function ResendWelcomeButton({ userId }: { userId: string }) {
  const router = useRouter();
  const [message, setMessage] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onClick() {
    setPending(true);
    setMessage(null);
    const response = await fetch(`/api/users/${userId}/resend-welcome`, {
      method: "POST",
    });
    const body: unknown = await response.json();
    setPending(false);
    if (!response.ok) {
      setMessage(readError(body) ?? "Could not resend the welcome email");
      return;
    }
    setMessage("Welcome email sent");
    router.refresh();
  }

  return (
    <div className="space-y-1">
      <Button type="button" onClick={onClick} disabled={pending}>
        Resend welcome email
      </Button>
      {message ? <p role="status">{message}</p> : null}
    </div>
  );
}

function readError(body: unknown): string | null {
  if (
    typeof body === "object" &&
    body !== null &&
    "error" in body &&
    typeof body.error === "object" &&
    body.error !== null &&
    "message" in body.error &&
    typeof body.error.message === "string"
  ) {
    return body.error.message;
  }
  return null;
}

function isCounts(
  body: unknown,
): body is { data: { sent: number; failed: number; skipped: number } } {
  return (
    typeof body === "object" &&
    body !== null &&
    "data" in body &&
    typeof body.data === "object" &&
    body.data !== null &&
    "sent" in body.data
  );
}
