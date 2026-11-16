"use client";

import { useTranslations } from "next-intl";
import { type FormEvent, startTransition, useActionState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import type { ActionResult } from "@/lib/actions";
import { IDEA_RESPONSE_MAX, IDEA_STATUSES } from "@/modules/ideas/access";
import { reviewIdeaAction } from "@/modules/ideas/actions";

interface ReviewFormProps {
  ideaId: string;
  status: (typeof IDEA_STATUSES)[number];
  response: string | null;
}

const initialState: ActionResult = { ok: false, error: "" };

/** Reviewers move the idea through its statuses and answer the author. */
export function ReviewForm({ ideaId, status, response }: ReviewFormProps) {
  const t = useTranslations("pulse.ideas.review");
  const ts = useTranslations("pulse.ideas.status");
  const [state, formAction, pending] = useActionState(reviewIdeaAction, initialState);

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    startTransition(() => formAction(data));
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      <input type="hidden" name="ideaId" value={ideaId} />
      {state.ok ? <Alert variant="success">{t("saved")}</Alert> : null}
      {!state.ok && state.error ? <Alert variant="danger">{state.error}</Alert> : null}
      <FormField id="status" label={t("status")}>
        <Select id="status" name="status" defaultValue={status}>
          {IDEA_STATUSES.map((value) => (
            <option key={value} value={value}>
              {ts(value)}
            </option>
          ))}
        </Select>
      </FormField>
      <FormField id="response" label={t("response")}>
        <Textarea
          id="response"
          name="response"
          maxLength={IDEA_RESPONSE_MAX}
          defaultValue={response ?? ""}
          className="min-h-24"
          aria-describedby="response-hint"
        />
      </FormField>
      <p id="response-hint" className="text-muted-foreground text-xs">
        {t("responseHint")}
      </p>
      <div className="flex justify-end">
        <Button type="submit" disabled={pending} aria-busy={pending}>
          {t("save")}
        </Button>
      </div>
    </form>
  );
}
