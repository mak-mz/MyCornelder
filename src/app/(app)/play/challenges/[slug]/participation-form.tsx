"use client";

import { useTranslations } from "next-intl";
import { useActionState } from "react";
import { MediaField } from "@/components/media/media-field";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";
import { Textarea } from "@/components/ui/textarea";
import type { ActionResult } from "@/lib/actions";
import { submitParticipationAction } from "@/modules/play/actions";

const initialState: ActionResult = { ok: false, error: "" };

/** Registers participation; a validator approves it before any XP is awarded. */
export function ParticipationForm({
  challengeId,
  open,
  resubmit,
}: {
  challengeId: string;
  /** False once a participation is pending or approved; kept mounted by the page. */
  open: boolean;
  resubmit: boolean;
}) {
  const t = useTranslations("play.participate");
  const [state, formAction, pending] = useActionState(
    submitParticipationAction,
    initialState,
  );

  if (state.ok) {
    return <Alert variant="success">{t("sent")}</Alert>;
  }
  if (!open) return null;

  return (
    <form action={formAction} className="space-y-4">
      <input type="hidden" name="challengeId" value={challengeId} />
      {!state.ok && state.error ? <Alert variant="danger">{state.error}</Alert> : null}
      <p className="text-muted-foreground text-sm">
        {resubmit ? t("resubmitHint") : t("hint")}
      </p>
      <FormField id="participation-note" label={t("note")}>
        <Textarea
          id="participation-note"
          name="note"
          maxLength={1000}
          rows={3}
          placeholder={t("notePlaceholder")}
        />
      </FormField>
      <MediaField name="evidenceMediaId" purpose="playEvidence" label={t("evidence")} />
      <Button
        type="submit"
        variant="accent"
        disabled={pending}
        aria-busy={pending}
        className="w-full"
      >
        {resubmit ? t("resubmit") : t("submit")}
      </Button>
    </form>
  );
}
