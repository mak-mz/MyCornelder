"use client";

import { RefreshCw } from "lucide-react";
import { useTranslations } from "next-intl";
import { useActionState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import type { ActionResult } from "@/lib/actions";
import { resyncCardWalletsAction } from "@/modules/cards/admin-actions";

interface CardWalletStatusProps {
  cardId: string;
  /** The employee saved the card to Google Wallet. */
  googleSaved: boolean;
  /** iPhones registered for the card's Apple pass. */
  appleDevices: number;
}

const initialState: ActionResult = { ok: false, error: "" };

/** Where the card's wallet passes are, and a way to send them the card again. */
export function CardWalletStatus({
  cardId,
  googleSaved,
  appleDevices,
}: CardWalletStatusProps) {
  const t = useTranslations("adminCards.card.wallets");
  const [state, formAction, pending] = useActionState(
    resyncCardWalletsAction,
    initialState,
  );
  const inAWallet = googleSaved || appleDevices > 0;
  return (
    <section className="space-y-3">
      <h2 className="text-base font-semibold">{t("title")}</h2>
      <ul className="text-sm">
        <li>{googleSaved ? t("googleSaved") : t("googleNone")}</li>
        <li>
          {appleDevices > 0 ? t("appleDevices", { count: appleDevices }) : t("appleNone")}
        </li>
      </ul>
      {inAWallet ? (
        <form action={formAction} className="space-y-3">
          <input type="hidden" name="cardId" value={cardId} />
          <p className="text-muted-foreground text-sm">{t("resyncHint")}</p>
          <Button type="submit" variant="secondary" disabled={pending}>
            <RefreshCw />
            {t("resync")}
          </Button>
          {/* Alert carries role="alert"; it is cleared while pending so each result is announced. */}
          <div>
            {!pending && state.ok ? (
              <Alert variant="success">{t("resynced")}</Alert>
            ) : null}
            {!pending && !state.ok && state.error ? (
              <Alert variant="danger">{state.error}</Alert>
            ) : null}
          </div>
        </form>
      ) : null}
    </section>
  );
}
