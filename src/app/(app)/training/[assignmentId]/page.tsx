import { notFound, redirect } from "next/navigation";

import { ContentPlayer } from "@/components/training/content-player";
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
  if (!player) {
    notFound();
  }
  return (
    <section className="space-y-4">
      <h1 className="text-2xl font-semibold">{player.course.title}</h1>
      <p className="text-sm text-muted-foreground">
        {player.status}. Progress {player.progress.viewed} of {player.progress.total} ({player.progress.progressPct}%).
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
          <p className="text-sm text-muted-foreground">
            {player.assessment.unlocked
              ? `${player.assessment.type} is unlocked. Starting an attempt comes in the assessment release.`
              : "Complete all content to unlock."}
          </p>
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
    throw error;
  }
}
