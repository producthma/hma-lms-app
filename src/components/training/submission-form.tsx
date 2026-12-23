"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { uiTokens } from "@/lib/ui-tokens";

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
      <div className="space-y-1">
        <Label htmlFor="submission-text">Your answer</Label>
        <textarea id="submission-text" className={`${uiTokens.control} min-h-24 py-2`} name="text" />
      </div>
      <div className="space-y-1">
        <Label htmlFor="submission-file">Attachment</Label>
        <input
          id="submission-file"
          className="block w-full text-sm file:mr-3 file:rounded-lg file:border file:border-input file:bg-background file:px-3 file:py-2"
          name="file"
          type="file"
          accept=".pdf,.doc,.docx,.png,.jpg,.jpeg,.zip"
        />
      </div>
      <Button type="submit" variant="primary" disabled={pending}>
        Submit
      </Button>
      {message ? (
        <p className="text-sm" role="alert">
          {message}
        </p>
      ) : null}
    </form>
  );
}
