"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { Button } from "@/components/ui/button";

export function StartAssessment({
  assignmentId,
  attemptId,
}: {
  assignmentId: string;
  attemptId: string | null;
}) {
  const router = useRouter();
  const [message, setMessage] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function start() {
    if (attemptId) {
      router.push(`/assessments/${attemptId}`);
      return;
    }
    setPending(true);
    const response = await fetch(`/api/assignments/${assignmentId}/attempts`, { method: "POST" });
    const body = (await response.json()) as { data?: { id: string }; error?: { message: string; details?: { code?: string } } };
    setPending(false);
    if (!response.ok || !body.data) {
      setMessage(body.error?.details?.code === "ASSIGNMENT_NOT_ACTIVE" ? "Your manager removed this training." : body.error?.message ?? "The assessment could not be started.");
      return;
    }
    router.push(`/assessments/${body.data.id}`);
  }

  return (
    <div className="space-y-2">
      <Button type="button" onClick={start} disabled={pending}>{attemptId ? "Continue assessment" : "Start assessment"}</Button>
      {message ? <p className="text-sm">{message}</p> : null}
    </div>
  );
}
