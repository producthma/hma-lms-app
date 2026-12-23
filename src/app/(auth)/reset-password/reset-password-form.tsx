"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";

import { AuthCard } from "@/components/shared/auth-card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { uiTokens } from "@/lib/ui-tokens";

export function ResetPasswordForm() {
  const token = useSearchParams().get("token") ?? "";
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setPending(true);
    setMessage(null);
    const response = await fetch("/api/auth/reset-password", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ token, password }),
    });
    const body: unknown = await response.json();
    setPending(false);
    if (!response.ok) {
      setMessage(readError(body) ?? "This link is invalid or has expired.");
      return;
    }
    router.push("/login");
  }

  return (
    <AuthCard title="Set a new password" description="Use at least 10 characters.">
      {token ? (
        <form className="space-y-4" onSubmit={onSubmit}>
          <div className="space-y-1">
            <Label htmlFor="password">New password</Label>
            <Input
              id="password"
              type="password"
              autoComplete="new-password"
              minLength={10}
              required
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />
          </div>
          {message ? (
            <p role="alert" className="text-sm text-destructive">
              {message}
            </p>
          ) : null}
          <Button type="submit" variant="primary" disabled={pending} className="w-full">
            {pending ? "Saving…" : "Save password"}
          </Button>
        </form>
      ) : (
        <p role="alert">This link is missing a token.</p>
      )}
      <Link href="/login" className={`inline-flex min-h-11 items-center text-sm md:min-h-8 ${uiTokens.link}`}>
        Back to sign in
      </Link>
    </AuthCard>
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
