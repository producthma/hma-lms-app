"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { Card } from "@/components/shared/card-grid";
import { Button } from "@/components/ui/button";
import { uiTokens } from "@/lib/ui-tokens";

type Question = { id: string; text: string; points: number; options: { id: string; text: string }[]; wrong?: boolean; correctOptionId?: string };

export function QuizRunner({
  attemptId,
  questions,
  initialAnswers,
  submitted,
  scorePct,
  passed,
  passPct,
}: {
  attemptId: string;
  questions: Question[];
  initialAnswers: Record<string, string>;
  submitted: boolean;
  scorePct: number | null;
  passed: boolean | null;
  passPct: number;
}) {
  const router = useRouter();
  const [answers, setAnswers] = useState(initialAnswers);
  const [message, setMessage] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function choose(questionId: string, optionId: string) {
    const next = { ...answers, [questionId]: optionId };
    setAnswers(next);
    const response = await fetch(`/api/attempts/${attemptId}/answers`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ answers: { [questionId]: optionId } }),
    });
    if (!response.ok) {
      const body = (await response.json()) as { error?: { message: string; details?: { code?: string } } };
      setMessage(body.error?.details?.code === "ASSIGNMENT_NOT_ACTIVE" ? "Your manager removed this training." : body.error?.message ?? "The answer was not saved.");
    }
  }

  async function submit() {
    if (!window.confirm("Submit this attempt?")) {
      return;
    }
    setPending(true);
    const response = await fetch(`/api/attempts/${attemptId}/submit`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ answers }),
    });
    setPending(false);
    if (!response.ok) {
      const body = (await response.json()) as { error?: { message: string; details?: { code?: string } } };
      setMessage(body.error?.details?.code === "ASSIGNMENT_NOT_ACTIVE" ? "Your manager removed this training." : body.error?.message ?? "Submit failed.");
      return;
    }
    router.refresh();
  }

  return (
    <section className="space-y-4">
      {submitted ? (
        <p className="text-sm tabular-nums">
          Score {scorePct}% · {passed ? "Passed" : "Not passed"} · pass mark {passPct}%
        </p>
      ) : null}
      <ol className="space-y-4">
        {questions.map((question, index) => (
          <li key={question.id}>
            <Card>
              <fieldset className="space-y-2">
                <legend className={uiTokens.h3}>
                  {index + 1}. {question.text}
                </legend>
                {question.wrong && submitted ? <p className="text-sm">This answer was wrong.</p> : null}
                {question.correctOptionId && submitted ? <p className="text-sm">Correct option: {question.correctOptionId}</p> : null}
                <div className="space-y-2">
                  {question.options.map((option) => (
                    <label key={option.id} className="flex min-h-11 items-center gap-2 text-sm md:min-h-8">
                      <input
                        type="radio"
                        name={question.id}
                        checked={answers[question.id] === option.id}
                        disabled={submitted}
                        onChange={() => choose(question.id, option.id)}
                      />
                      {option.text}
                    </label>
                  ))}
                </div>
              </fieldset>
            </Card>
          </li>
        ))}
      </ol>
      {submitted ? null : (
        <Button type="button" variant="primary" onClick={submit} disabled={pending}>
          Submit
        </Button>
      )}
      {message ? (
        <p className="text-sm" role="alert">
          {message}
        </p>
      ) : null}
    </section>
  );
}
