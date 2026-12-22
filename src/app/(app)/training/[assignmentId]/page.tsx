import { notFound, redirect } from "next/navigation";

import { ContentPlayer } from "@/components/training/content-player";
import { StartAssessment } from "@/components/training/start-assessment";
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
    return <p role="status">Your manager removed this training.</p>;
  }
  if (!player) {
    notFound();
  }
  return (
    <section className="space-y-4">
      <h1 className="text-2xl font-semibold">{player.course.title}</h1>
      <p className="text-sm text-muted-foreground">
        {player.status} · {player.source}{player.kpi ? ` · ${player.kpi.name}` : ""}
        {player.deadline ? ` · Due ${player.deadline.toISOString().slice(0, 10)}` : ""}
        {player.isOverdue ? " · Overdue" : ""}. Progress {player.progress.viewed} of {player.progress.total} ({player.progress.progressPct}%).
      </p>
      <div className="h-2 rounded-full bg-muted">
        <div className="h-2 rounded-full bg-primary" style={{ width: `${player.progress.progressPct}%` }} />
      </div>
      {player.contents.map((item) => (
        <ContentPlayer key={item.id} assignmentId={player.id} item={item} />
      ))}
      <article className="rounded-xl border p-4">
        <h2 className="font-medium">Assessment</h2>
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
          <p className="text-sm text-muted-foreground">This course has no assessment.</p>
        )}
      </article>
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
