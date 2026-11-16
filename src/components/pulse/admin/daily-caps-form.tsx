"use client";

import { useTranslations } from "next-intl";
import { type FormEvent, startTransition, useActionState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { ActionResult } from "@/lib/actions";
import { type ActivityRuleKey, MAX_DAILY_CAP } from "@/modules/play/activity-rules";
import { saveDailyCapsAction } from "@/modules/pulse/moderation-actions";

interface DailyCapsFormProps {
  rules: { key: ActivityRuleKey; name: string; points: number | null; cap: number }[];
}

const initialState: ActionResult = { ok: false, error: "" };

/** How many times a day each activity may earn points (0 = never). */
export function DailyCapsForm({ rules }: DailyCapsFormProps) {
  const t = useTranslations("pulseAdmin.points");
  const [state, formAction, pending] = useActionState(saveDailyCapsAction, initialState);

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    startTransition(() => formAction(data));
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      {state.ok ? <Alert variant="success">{t("saved")}</Alert> : null}
      {!state.ok && state.error ? <Alert variant="danger">{state.error}</Alert> : null}
      <ul className="divide-border divide-y">
        {rules.map((rule) => (
          <li
            key={rule.key}
            className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0"
          >
            <label htmlFor={`cap-${rule.key}`} className="min-w-0 text-sm">
              <span className="block font-medium">{rule.name}</span>
              <span className="text-muted-foreground block text-xs">
                {rule.points === null
                  ? t("ruleMissing")
                  : t("pointsEach", { points: rule.points })}
              </span>
            </label>
            <span className="flex items-center gap-2 text-sm">
              <Input
                id={`cap-${rule.key}`}
                name={rule.key}
                type="number"
                min={0}
                max={MAX_DAILY_CAP}
                step={1}
                required
                defaultValue={rule.cap}
                className="w-20"
              />
              <span className="text-muted-foreground text-xs">{t("perDay")}</span>
            </span>
          </li>
        ))}
      </ul>
      <p className="text-muted-foreground text-xs">{t("hint", { max: MAX_DAILY_CAP })}</p>
      <div className="flex justify-end">
        <Button type="submit" disabled={pending} aria-busy={pending}>
          {t("save")}
        </Button>
      </div>
    </form>
  );
}
