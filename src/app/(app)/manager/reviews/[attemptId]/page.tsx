import Link from "next/link";
import { notFound, redirect } from "next/navigation";

import { Button } from "@/components/ui/button";
import { getCurrentActor } from "@/server/auth/currentUser";
import { AppError } from "@/server/lib/errors";
import { getPassPct } from "@/server/lib/settings";
import { getAttempt, gradeSubmission } from "@/server/services/attempt.service";

export const instant = false;

export default async function ReviewDetailPage({ params }: { params: Promise<{ attemptId: string }> }) {
  const actor = await getCurrentActor();
  if (!actor) {
    redirect("/login");
  }
  const { attemptId } = await params;
  const attempt = await load(actor, attemptId);
  if (!attempt) {
    notFound();
  }
  const passPct = await getPassPct();
  return (
    <section className="space-y-4">
      <Link className="text-sm underline" href="/manager/reviews">Back to reviews</Link>
      <h1 className="text-2xl font-semibold">Review submission</h1>
      {attempt.submissionText ? <p>{attempt.submissionText}</p> : null}
      {attempt.submissionFileKey ? (
        <a className="underline" href={`/api/files/${attempt.submissionFileKey.split("/").map(encodeURIComponent).join("/")}`}>Download file</a>
      ) : null}
      <p className="text-sm text-muted-foreground">Pass mark {passPct}%. A score at or above it passes.</p>
      <form className="space-y-3" action={grade}>
        <input type="hidden" name="attemptId" value={attempt.id} />
        <input className="rounded border px-3 py-2" name="scorePct" type="number" min={0} max={100} required aria-label="Score" />
        <textarea className="min-h-20 w-full rounded border p-3" name="feedback" placeholder="Feedback" />
        <Button type="submit">Submit grade</Button>
      </form>
    </section>
  );
}

async function load(actor: NonNullable<Awaited<ReturnType<typeof getCurrentActor>>>, attemptId: string) {
  try {
    return await getAttempt(actor, attemptId);
  } catch (error) {
    if (error instanceof AppError && (error.code === "NOT_FOUND" || error.code === "FORBIDDEN")) {
      return null;
    }
    throw error;
  }
}

async function grade(formData: FormData) {
  "use server";
  const { getCurrentActor: current } = await import("@/server/auth/currentUser");
  const actor = await current();
  if (!actor) {
    return;
  }
  await gradeSubmission(actor, String(formData.get("attemptId")), Number(formData.get("scorePct")), String(formData.get("feedback") || "") || undefined);
}
