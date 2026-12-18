import { notFound, redirect } from "next/navigation";

import { QuizRunner } from "@/components/training/quiz-runner";
import { SubmissionForm } from "@/components/training/submission-form";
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
    return <p>Your manager removed this training.</p>;
  }
  const submitted = loaded.status !== "IN_PROGRESS";
  return (
    <section className="space-y-4">
      <h1 className="text-2xl font-semibold">Assessment</h1>
      {loaded.assessmentType === "SUBMISSION" ? (
        <div className="space-y-3">
          {loaded.instructions ? <p>{loaded.instructions}</p> : null}
          {loaded.submissionText ? <p className="text-sm">{loaded.submissionText}</p> : null}
          {loaded.feedback ? <p className="text-sm">Feedback: {loaded.feedback}</p> : null}
          {loaded.scorePct != null ? <p className="text-sm">Score {loaded.scorePct}% · {loaded.passed ? "Passed" : "Not passed"}</p> : null}
          <SubmissionForm attemptId={loaded.id} submitted={submitted} />
        </div>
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
