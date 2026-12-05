"use client";

import { useTranslations } from "next-intl";
import { useActionState, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import type { ActionResult } from "@/lib/actions";
import { setMyCardConsentAction } from "@/modules/cards/actions";

interface CardConsentProps {
  /** ISO date of the current consent, or null when the card is not published. */
  consentAt: string | null;
  /** Formatted consent date, in the viewer's language. */
  consentDate: string | null;
  /** Suspended or revoked by an administrator: the holder cannot publish. */
  locked: boolean;
}

const initialState: ActionResult = { ok: false, error: "" };

/** Publish the card (after an explicit tick) or withdraw consent. */
export function CardConsent({ consentAt, consentDate, locked }: CardConsentProps) {
  const t = useTranslations("myCard.consent");
  const [state, formAction, pending] = useActionState(
    setMyCardConsentAction,
    initialState,
  );
  const published = consentAt !== null;

  return (
    <form action={formAction} className="space-y-3">
      <h2 className="text-base font-semibold">{t("title")}</h2>
      {state.ok ? (
        <Alert variant="success">{published ? t("published") : t("withdrawn")}</Alert>
      ) : null}
      {!state.ok && state.error ? <Alert variant="danger">{state.error}</Alert> : null}
      {published ? (
        <>
          {consentDate ? (
            <p className="text-muted-foreground text-sm">
              {t("since", { date: consentDate })}
            </p>
          ) : null}
          <input type="hidden" name="consent" value="no" />
          <Button type="submit" variant="secondary" disabled={pending}>
            {t("withdraw")}
          </Button>
        </>
      ) : locked ? (
        <p className="text-sm">{t("locked")}</p>
      ) : (
        <PublishControls pending={pending} />
      )}
    </form>
  );
}

/**
 * The tick lives here, so it starts unticked every time the card is
 * unpublished: consent is asked for again after a withdrawal.
 */
function PublishControls({ pending }: { pending: boolean }) {
  const t = useTranslations("myCard.consent");
  const [agreed, setAgreed] = useState(false);
  return (
    <>
      <p className="text-sm">{t("body")}</p>
      <Checkbox
        id="card-consent"
        label={t("confirm")}
        checked={agreed}
        onChange={(event) => setAgreed(event.target.checked)}
      />
      <input type="hidden" name="consent" value="yes" />
      <Button type="submit" disabled={pending || !agreed}>
        {t("publish")}
      </Button>
    </>
  );
}
