import { notFound, redirect } from "next/navigation";

import { BackLink } from "@/components/shared/back-link";
import { Card } from "@/components/shared/card-grid";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { StatusBadge } from "@/components/shared/status-badge";
import { QuizRunner } from "@/components/training/quiz-runner";
import { SubmissionForm } from "@/components/training/submission-form";
import { uiTokens } from "@/lib/ui-tokens";
import { getCurrentActor } from "@/server/auth/currentUser";
import { AppError } from "@/server/lib/errors";
import { getAttempt } from "@/server/services/attempt.service";

export const instant = false;

export default async function AssessmentPage({ params }: { params: Promise<{ attemptId: string }> }) {
  const actor = await getCurrentActor();
  if (!actor) {
    redirect("/login");
  }
  const { attemptId } = await params;
  const loaded = await load(actor, attemptId);
  if (loaded === "missing") {
    notFound();
  }
  if (loaded === "removed") {
    return (
      <section className={uiTokens.page}>
        <BackLink href="/training">Back to training</BackLink>
        <PageHeader title="Assessment" />
        <EmptyState title="Training removed" description="Your manager removed this training." />
      </section>
    );
  }
  const submitted = loaded.status !== "IN_PROGRESS";
  return (
    <section className={uiTokens.page}>
      <BackLink href={`/training/${loaded.assignmentId}`}>Back to training</BackLink>
      <PageHeader
        title="Assessment"
        description={`Attempt ${loaded.attemptNo}. Pass mark ${loaded.passPctAtStart}%.`}
        actions={<StatusBadge status={loaded.status === "IN_PROGRESS" ? "IN_PROGRESS" : loaded.passed ? "COMPLETED" : loaded.passed === false ? "FAILED" : "PENDING_REVIEW"} />}
      />
      {loaded.assessmentType === "SUBMISSION" ? (
        <Card>
          {loaded.instructions ? <p>{loaded.instructions}</p> : null}
          {loaded.submissionText ? <p className="text-sm">{loaded.submissionText}</p> : null}
          {loaded.feedback ? <p className="text-sm">Feedback: {loaded.feedback}</p> : null}
          {loaded.scorePct != null ? (
            <p className="text-sm tabular-nums">
              Score {loaded.scorePct}% · {loaded.passed ? "Passed" : "Not passed"}
            </p>
          ) : null}
          <SubmissionForm attemptId={loaded.id} submitted={submitted} />
        </Card>
      ) : (
        <QuizRunner
          attemptId={loaded.id}
          questions={loaded.questions}
          initialAnswers={loaded.answers}
          submitted={submitted}
          scorePct={loaded.scorePct}
          passed={loaded.passed}
          passPct={loaded.passPctAtStart}
        />
      )}
    </section>
  );
}

async function load(actor: NonNullable<Awaited<ReturnType<typeof getCurrentActor>>>, attemptId: string) {
  try {
    return await getAttempt(actor, attemptId);
  } catch (error) {
    if (error instanceof AppError && error.code === "NOT_FOUND") {
      return "missing" as const;
    }
    if (error instanceof AppError && error.details && typeof error.details === "object" && "code" in error.details && error.details.code === "ASSIGNMENT_NOT_ACTIVE") {
      return "removed" as const;
    }
    throw error;
  }
}
