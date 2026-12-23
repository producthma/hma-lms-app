import { notFound, redirect } from "next/navigation";

import { BackLink } from "@/components/shared/back-link";
import { Card } from "@/components/shared/card-grid";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { ProgressBar } from "@/components/shared/progress-bar";
import { SectionHeading } from "@/components/shared/section-heading";
import { SourceBadge } from "@/components/shared/source-badge";
import { StatusBadge } from "@/components/shared/status-badge";
import { ContentPlayer } from "@/components/training/content-player";
import { StartAssessment } from "@/components/training/start-assessment";
import { uiTokens } from "@/lib/ui-tokens";
import { getCurrentActor } from "@/server/auth/currentUser";
import { AppError } from "@/server/lib/errors";
import { getPlayer } from "@/server/services/enrollment.service";

export const instant = false;

export default async function TrainingPlayerPage({
  params,
}: {
  params: Promise<{ assignmentId: string }>;
}) {
  const actor = await getCurrentActor();
  if (!actor) {
    redirect("/login");
  }
  const { assignmentId } = await params;
  const player = await loadPlayer(actor, assignmentId);
  if (player === "removed") {
    return (
      <section className={uiTokens.page}>
        <BackLink href="/training">Back to training</BackLink>
        <PageHeader title="Training" />
        <EmptyState title="Training removed" description="Your manager removed this training." />
      </section>
    );
  }
  if (!player) {
    notFound();
  }
  return (
    <section className={uiTokens.page}>
      <BackLink href="/training">Back to training</BackLink>
      <PageHeader
        title={player.course.title}
        description={
          <>
            {player.kpi ? `${player.kpi.name} · ` : ""}
            {player.deadline ? `Due ${player.deadline.toISOString().slice(0, 10)}` : "No deadline"}
            {player.isOverdue ? " · Overdue" : ""}. Progress {player.progress.viewed} of {player.progress.total} (
            {player.progress.progressPct}%).
          </>
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge status={player.isOverdue ? "OVERDUE" : player.status} />
            <SourceBadge source={player.source} />
          </div>
        }
      />
      <ProgressBar value={player.progress.progressPct} label={`${player.course.title} progress`} />
      <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(16rem,1fr)]">
        <div className="space-y-4">
          {player.contents.length === 0 ? (
            <EmptyState title="No content" description="This course has no content items." />
          ) : (
            player.contents.map((item) => <ContentPlayer key={item.id} assignmentId={player.id} item={item} />)
          )}
        </div>
        <Card>
          <SectionHeading>Assessment</SectionHeading>
          {player.assessment ? (
            <div className="space-y-2 text-sm">
              <p>
                {player.assessment.type}. {player.assessment.attemptsLeft} attempts left.
                {player.assessment.timeLimitMinutes ? ` Time limit ${player.assessment.timeLimitMinutes} minutes.` : ""}
              </p>
              {player.status === "FAILED" ? <p>Ask your manager to reset attempts.</p> : null}
              {player.assessment.unlocked ? (
                <StartAssessment assignmentId={player.id} attemptId={player.assessment.inProgressAttemptId} />
              ) : (
                <p>Complete all content to unlock.</p>
              )}
            </div>
          ) : (
            <EmptyState title="No assessment" description="This course has no assessment." />
          )}
        </Card>
      </div>
    </section>
  );
}

async function loadPlayer(actor: NonNullable<Awaited<ReturnType<typeof getCurrentActor>>>, assignmentId: string) {
  try {
    return await getPlayer(actor, assignmentId);
  } catch (error) {
    if (error instanceof AppError && error.code === "NOT_FOUND") {
      return null;
    }
    if (error instanceof AppError && error.details && typeof error.details === "object" && "code" in error.details && error.details.code === "ASSIGNMENT_NOT_ACTIVE") {
      return "removed" as const;
    }
    throw error;
  }
}
