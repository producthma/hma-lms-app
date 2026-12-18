"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { Button } from "@/components/ui/button";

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
        <p className="text-sm">
          Score {scorePct}% · {passed ? "Passed" : "Not passed"} · pass mark {passPct}%
        </p>
      ) : null}
      <ol className="space-y-4">
        {questions.map((question, index) => (
          <li key={question.id} className="space-y-2 rounded-xl border p-4">
            <p className="font-medium">{index + 1}. {question.text}</p>
            {question.wrong && submitted ? <p className="text-sm">This answer was wrong.</p> : null}
            {question.correctOptionId && submitted ? <p className="text-sm">Correct option: {question.correctOptionId}</p> : null}
            <div className="space-y-1">
              {question.options.map((option) => (
                <label key={option.id} className="flex items-center gap-2 text-sm">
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
          </li>
        ))}
      </ol>
      {submitted ? null : <Button type="button" onClick={submit} disabled={pending}>Submit</Button>}
      {message ? <p className="text-sm">{message}</p> : null}
    </section>
  );
}
