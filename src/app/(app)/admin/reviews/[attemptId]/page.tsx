import { notFound, redirect } from "next/navigation";

import { BackLink } from "@/components/shared/back-link";
import { Card } from "@/components/shared/card-grid";
import { PageHeader } from "@/components/shared/page-header";
import { SectionHeading } from "@/components/shared/section-heading";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { uiTokens } from "@/lib/ui-tokens";
import { getCurrentActor } from "@/server/auth/currentUser";
import { AppError } from "@/server/lib/errors";
import { getPassPct } from "@/server/lib/settings";
import { getAttempt, gradeSubmission } from "@/server/services/attempt.service";

export const instant = false;

export default async function AdminReviewDetailPage({ params }: { params: Promise<{ attemptId: string }> }) {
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
    <section className={uiTokens.page}>
      <BackLink href="/admin/reviews">Back to reviews</BackLink>
      <PageHeader title="Review submission" description={`Pass mark ${passPct}%. A score at or above it passes.`} />
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <SectionHeading>Submission</SectionHeading>
          {attempt.submissionText ? <p>{attempt.submissionText}</p> : <p className="text-sm text-muted-foreground">No written answer.</p>}
          {attempt.submissionFileKey ? (
            <a className={uiTokens.link} href={`/api/files/${attempt.submissionFileKey.split("/").map(encodeURIComponent).join("/")}`}>
              Download file
            </a>
          ) : null}
        </Card>
        <Card>
          <SectionHeading>Grade</SectionHeading>
          <form className="space-y-3" action={grade}>
            <input type="hidden" name="attemptId" value={attempt.id} />
            <div className="space-y-1">
              <Label htmlFor="scorePct">Score</Label>
              <input
                id="scorePct"
                className={uiTokens.control}
                name="scorePct"
                type="number"
                min={0}
                max={100}
                required
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="feedback">Feedback</Label>
              <textarea id="feedback" className={`${uiTokens.control} min-h-24 py-2`} name="feedback" />
            </div>
            <Button type="submit" variant="primary">
              Submit grade
            </Button>
          </form>
        </Card>
      </div>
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
