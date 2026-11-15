"use client";

import { useTranslations } from "next-intl";
import { useActionState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { ActionResult } from "@/lib/actions";
import { submitQuizAction } from "@/modules/play/actions";
import type { PublicQuizQuestion } from "@/modules/play/quiz";
import type { QuizOutcome } from "@/modules/play/service";

const initialState: ActionResult<QuizOutcome> = { ok: false, error: "" };

interface QuizFormProps {
  challengeId: string;
  questions: PublicQuizQuestion[];
  /** False once the employee may not answer (completed, no attempts left…). */
  open: boolean;
  title: string;
}

/**
 * The answer key stays on the server: the score comes back from the action.
 * Kept mounted by the page, so the result stays visible after the refresh
 * that follows scoring, even when the quiz is then closed for this employee.
 */
export function QuizForm({ challengeId, questions, open, title }: QuizFormProps) {
  const [state, formAction, pending] = useActionState(submitQuizAction, initialState);
  if (!state.ok && !open) return null;
  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
      </CardHeader>
      <CardContent>
        <QuizBody
          state={state}
          formAction={formAction}
          pending={pending}
          challengeId={challengeId}
          questions={questions}
        />
      </CardContent>
    </Card>
  );
}

interface QuizBodyProps {
  state: ActionResult<QuizOutcome>;
  formAction: (formData: FormData) => void;
  pending: boolean;
  challengeId: string;
  questions: PublicQuizQuestion[];
}

function QuizBody({ state, formAction, pending, challengeId, questions }: QuizBodyProps) {
  const t = useTranslations("play.quiz");
  if (state.ok) {
    const result = state.data;
    return (
      <div className="space-y-3" role="status">
        <Alert
          variant={result.passed ? "success" : "warning"}
          title={result.passed ? t("passed") : t("failed")}
        >
          {t("score", {
            score: result.score,
            correct: result.correct,
            total: result.total,
          })}
          {result.passed && result.xpAwarded > 0
            ? ` ${t("earned", { xp: result.xpAwarded })}`
            : ""}
          {!result.passed ? ` ${t("attemptsLeft", { count: result.attemptsLeft })}` : ""}
        </Alert>
        {!result.passed && result.attemptsLeft > 0 ? (
          <Button
            type="button"
            variant="secondary"
            onClick={() => window.location.reload()}
          >
            {t("retry")}
          </Button>
        ) : null}
      </div>
    );
  }

  return (
    <form action={formAction} className="space-y-6">
      <input type="hidden" name="challengeId" value={challengeId} />
      {!state.ok && state.error ? <Alert variant="danger">{state.error}</Alert> : null}
      <ol className="space-y-5">
        {questions.map((question, index) => (
          <li key={question.id}>
            <fieldset className="space-y-2">
              <legend className="font-medium">
                {index + 1}. {question.prompt}
              </legend>
              <div className="grid gap-2 sm:grid-cols-2">
                {question.options.map((option, optionIndex) => (
                  <label
                    key={optionIndex}
                    className="border-border has-[:checked]:border-primary has-[:checked]:bg-info-soft flex cursor-pointer items-center gap-3 rounded-md border p-3 text-sm"
                  >
                    <input
                      type="radio"
                      name={`answer_${question.id}`}
                      value={optionIndex}
                      required
                      className="accent-primary size-4"
                    />
                    {option}
                  </label>
                ))}
              </div>
            </fieldset>
          </li>
        ))}
      </ol>
      <Button type="submit" variant="accent" disabled={pending} aria-busy={pending}>
        {pending ? t("submitting") : t("submit")}
      </Button>
    </form>
  );
}
