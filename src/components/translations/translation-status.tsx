"use client";

import { Languages } from "lucide-react";
import { useTranslations } from "next-intl";
import { useActionState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import type { ActionResult } from "@/lib/actions";
import {
  type BacklogActionData,
  translateBacklogAction,
} from "@/modules/translations/actions";

const initialState: ActionResult<BacklogActionData> = { ok: false, error: "" };

interface TranslationStatusProps {
  enabled: boolean;
  total: number;
  translated: number;
  edited: number;
}

/** Progress of English translations, with a button to translate existing content. */
export function TranslationStatus({
  enabled,
  total,
  translated,
  edited,
}: TranslationStatusProps) {
  const t = useTranslations("translation.admin");
  const [state, run, pending] = useActionState(
    () => translateBacklogAction(),
    initialState,
  );
  const done = state.ok
    ? Math.min(total, translated + state.data.translated)
    : translated;
  const percent = total === 0 ? 100 : Math.round((done / total) * 100);

  return (
    <div className="space-y-4">
      {!enabled ? <Alert variant="warning">{t("disabled")}</Alert> : null}
      <div className="space-y-1">
        <p className="text-sm">{t("progress", { done, total, edited })}</p>
        <div
          className="bg-surface-muted h-2 overflow-hidden rounded-full"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={percent}
          aria-label={t("progressLabel")}
        >
          <div
            className="bg-accent h-full transition-all"
            style={{ width: `${percent}%` }}
          />
        </div>
      </div>
      {state.ok ? (
        <Alert variant={state.data.remaining > 0 ? "info" : "success"}>
          {state.data.remaining > 0
            ? t("batchDone", {
                count: state.data.translated,
                remaining: state.data.remaining,
              })
            : t("allDone", { count: state.data.translated })}
        </Alert>
      ) : null}
      {!state.ok && state.error ? <Alert variant="danger">{state.error}</Alert> : null}
      <form action={run}>
        <Button type="submit" disabled={!enabled || pending} aria-busy={pending}>
          <Languages aria-hidden="true" />
          {pending ? t("working") : t("run")}
        </Button>
      </form>
      <p className="text-muted-foreground text-xs">{t("hint")}</p>
    </div>
  );
}
