"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { Button } from "@/components/ui/button";

export function SubmissionForm({ attemptId, submitted }: { attemptId: string; submitted: boolean }) {
  const router = useRouter();
  const [message, setMessage] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function submit(formData: FormData) {
    setPending(true);
    const response = await fetch(`/api/attempts/${attemptId}/submit`, { method: "POST", body: formData });
    const body = (await response.json()) as { error?: { message: string } };
    setPending(false);
    if (!response.ok) {
      setMessage(body.error?.message ?? "Submit failed.");
      return;
    }
    router.refresh();
  }

  if (submitted) {
    return <p className="text-sm">Submitted. Waiting for review.</p>;
  }
  return (
    <form className="space-y-3" action={submit}>
      <textarea className="min-h-24 w-full rounded-lg border p-3" name="text" placeholder="Your answer" />
      <input name="file" type="file" accept=".pdf,.doc,.docx,.png,.jpg,.jpeg,.zip" />
      <Button type="submit" disabled={pending}>Submit</Button>
      {message ? <p className="text-sm">{message}</p> : null}
    </form>
  );
}
