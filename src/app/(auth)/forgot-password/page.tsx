"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";

import { AuthCard } from "@/components/shared/auth-card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { uiTokens } from "@/lib/ui-tokens";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setPending(true);
    setMessage(null);
    const response = await fetch("/api/auth/forgot-password", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email }),
    });
    setPending(false);
    if (response.status === 429) {
      setMessage("Too many requests. Try again later.");
      return;
    }
    setMessage(
      "If an account exists for that email, a reset link is on its way.",
    );
  }

  return (
    <AuthCard title="Forgot password" description="We will email a link if the account exists.">
      <form className="space-y-4" onSubmit={onSubmit}>
        <div className="space-y-1">
          <Label htmlFor="email">Email</Label>
          <Input
            id="email"
            type="email"
            autoComplete="username"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
        </div>
        {message ? <p role="status">{message}</p> : null}
        <Button type="submit" variant="primary" disabled={pending} className="w-full">
          {pending ? "Sending…" : "Send reset link"}
        </Button>
      </form>
      <Link href="/login" className={`inline-flex min-h-11 items-center text-sm md:min-h-8 ${uiTokens.link}`}>
        Back to sign in
      </Link>
    </AuthCard>
  );
}
