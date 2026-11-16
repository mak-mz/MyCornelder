"use client";

import { Check, EyeOff, RotateCcw } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import type { ActionResult } from "@/lib/actions";
import {
  dismissReportsAction,
  hideContentAction,
  restoreContentAction,
} from "@/modules/pulse/moderation-actions";

interface ModerationButtonsProps {
  kind: "post" | "comment";
  id: string;
  /** "queue": hide or dismiss; "hidden": restore. */
  mode: "queue" | "hidden";
}

export function ModerationButtons({ kind, id, mode }: ModerationButtonsProps) {
  const t = useTranslations("pulseAdmin.moderation");
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");

  const run = (action: (kind: string, id: string) => Promise<ActionResult>) =>
    startTransition(async () => {
      setError("");
      const result = await action(kind, id);
      if (!result.ok) setError(result.error);
    });

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        {mode === "queue" ? (
          <>
            <Button
              size="sm"
              variant="danger"
              disabled={pending}
              onClick={() => {
                if (window.confirm(t("confirmHide"))) run(hideContentAction);
              }}
            >
              <EyeOff aria-hidden="true" />
              {t("hide")}
            </Button>
            <Button
              size="sm"
              variant="secondary"
              disabled={pending}
              onClick={() => run(dismissReportsAction)}
            >
              <Check aria-hidden="true" />
              {t("dismiss")}
            </Button>
          </>
        ) : (
          <Button
            size="sm"
            variant="secondary"
            disabled={pending}
            onClick={() => run(restoreContentAction)}
          >
            <RotateCcw aria-hidden="true" />
            {t("restore")}
          </Button>
        )}
      </div>
      {error ? <Alert variant="danger">{error}</Alert> : null}
    </div>
  );
}
