"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { Button } from "@/components/ui/button";

export function EnrollButton({ courseId, label }: { courseId: string; label: string }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function enroll() {
    setPending(true);
    setError(null);
    const response = await fetch("/api/assignments/self-enroll", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ courseId }),
    });
    const body = (await response.json()) as { data?: { id: string }; error?: { message: string } };
    setPending(false);
    if (!response.ok || !body.data) {
      setError(body.error?.message ?? "Enrollment failed");
      return;
    }
    router.push(`/training/${body.data.id}`);
    router.refresh();
  }

  return (
    <div className="space-y-2">
      <Button type="button" variant="primary" onClick={enroll} disabled={pending}>
        {pending ? "Enrolling…" : label}
      </Button>
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
    </div>
  );
}
