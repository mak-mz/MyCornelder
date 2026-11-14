"use client";

import { Check, HelpCircle, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useActionState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import type { RsvpStatus } from "@/generated/prisma/enums";
import type { ActionResult } from "@/lib/actions";
import { rsvpAction } from "@/modules/events/actions";

interface RsvpButtonsProps {
  eventId: string;
  current: RsvpStatus | null;
  full: boolean;
}

const initialState: ActionResult = { ok: false, error: "" };

const OPTIONS: {
  status: RsvpStatus;
  icon: typeof Check;
  variant: "accent" | "secondary";
}[] = [
  { status: "GOING", icon: Check, variant: "accent" },
  { status: "MAYBE", icon: HelpCircle, variant: "secondary" },
  { status: "DECLINED", icon: X, variant: "secondary" },
];

export function RsvpButtons({ eventId, current, full }: RsvpButtonsProps) {
  const t = useTranslations("events.rsvp");
  const [state, formAction, pending] = useActionState(rsvpAction, initialState);

  return (
    <div className="space-y-3">
      {state.ok ? <Alert variant="success">{t("saved")}</Alert> : null}
      {!state.ok && state.error ? <Alert variant="danger">{state.error}</Alert> : null}
      {current ? (
        <p className="text-sm">
          {t("current")}: <strong>{t(current)}</strong>
        </p>
      ) : null}
      <div className="flex flex-wrap gap-2">
        {OPTIONS.map(({ status, icon: Icon, variant }) => {
          const disabled = pending || (status === "GOING" && full && current !== "GOING");
          return (
            <form key={status} action={formAction}>
              <input type="hidden" name="eventId" value={eventId} />
              <input type="hidden" name="status" value={status} />
              <Button
                type="submit"
                variant={current === status ? "primary" : variant}
                disabled={disabled}
                aria-pressed={current === status}
              >
                <Icon aria-hidden="true" />
                {t(status)}
              </Button>
            </form>
          );
        })}
      </div>
      {full && current !== "GOING" ? (
        <p className="text-warning text-xs">{t("fullHint")}</p>
      ) : null}
    </div>
  );
}
