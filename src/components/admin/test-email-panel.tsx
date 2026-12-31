"use client";

import { useState } from "react";

import { Card, CardTitle } from "@/components/shared/card-grid";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function TestEmailPanel() {
  const [to, setTo] = useState("");
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const [failed, setFailed] = useState(false);

  async function send() {
    setPending(true);
    setMessage("");
    setFailed(false);
    const response = await fetch("/api/settings/test-email", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ to }),
    });
    const body = await response.json() as {
      data?: { recipient: string; environment: string; from: string; sentAt: string };
      error?: { message: string };
    };
    setPending(false);
    if (!response.ok) {
      setFailed(true);
      setMessage(body.error?.message ?? "Could not send the test email");
      return;
    }
    const data = body.data;
    setMessage(
      data
        ? `Test email sent to ${data.recipient}. Environment ${data.environment}. Sender ${data.from}. Time ${data.sentAt}.`
        : "Test email sent.",
    );
  }

  return (
    <Card>
      <CardTitle>Send test email</CardTitle>
      <p className="text-sm text-muted-foreground">
        Sends one message that names the environment, the sender address, and the time.
        This works in every environment, including staging, and goes only to the address you type.
      </p>
      <Label htmlFor="test-email-recipient">Recipient</Label>
      <div className="flex flex-col gap-2 sm:flex-row">
        <Input
          id="test-email-recipient"
          type="email"
          autoComplete="email"
          value={to}
          onChange={(event) => setTo(event.target.value)}
        />
        <Button type="button" onClick={() => void send()} disabled={pending || to.trim().length === 0}>
          {pending ? "Sending…" : "Send"}
        </Button>
      </div>
      {message ? (
        <p className="text-sm" role="status" aria-live="polite">
          {failed ? `Could not send: ${message}` : message}
        </p>
      ) : null}
    </Card>
  );
}
