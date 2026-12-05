"use client";

import { Send } from "lucide-react";
import { useTranslations } from "next-intl";
import { useActionState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import type { ActionResult } from "@/lib/actions";
import {
  type ConsentAskSummary,
  askForConsentAction,
} from "@/modules/cards/admin-actions";

interface ConsentRequestFormProps {
  /** Cards waiting for their holder's consent. */
  waiting: number;
}

const initialState: ActionResult<ConsentAskSummary> = { ok: false, error: "" };

/** Asks everyone whose card waits for consent to publish it (roll-out, reminders). */
export function ConsentRequestForm({ waiting }: ConsentRequestFormProps) {
  const t = useTranslations("adminCards.consent");
  const [state, formAction, pending] = useActionState(askForConsentAction, initialState);
  return (
    <form action={formAction} className="space-y-3">
      <h2 className="text-base font-semibold">{t("title")}</h2>
      <p className="text-muted-foreground text-sm">{t("description")}</p>
      <Button
        type="submit"
        variant="secondary"
        disabled={pending || waiting === 0}
        onClick={(event) => {
          if (!window.confirm(t("confirm"))) event.preventDefault();
        }}
      >
        <Send />
        {t("button")}
      </Button>
      {waiting === 0 ? (
        <p className="text-muted-foreground text-sm">{t("noneWaiting")}</p>
      ) : null}
      {/* Alert carries role="alert"; it is cleared while pending so each result is announced. */}
      <div>
        {!pending && state.ok ? (
          <Alert variant="success">{t("sent", { ...state.data }).trim()}</Alert>
        ) : null}
        {!pending && !state.ok && state.error ? (
          <Alert variant="danger">{state.error}</Alert>
        ) : null}
      </div>
    </form>
  );
}
