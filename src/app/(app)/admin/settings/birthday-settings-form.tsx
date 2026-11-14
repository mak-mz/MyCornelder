"use client";

import { useTranslations } from "next-intl";
import { useActionState, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import type { ActionResult } from "@/lib/actions";
import { saveBirthdaySettingsAction } from "@/modules/admin/actions";

const initialState: ActionResult = { ok: false, error: "" };

interface BirthdaySettingsFormProps {
  values: { times: number; period: string };
  periods: readonly string[];
  maxTimes: number;
}

/** How many times, and per what period, the birthday animation plays. */
export function BirthdaySettingsForm({
  values,
  periods,
  maxTimes,
}: BirthdaySettingsFormProps) {
  const t = useTranslations("admin.settings.birthday");
  const tCommon = useTranslations("common");
  const [state, formAction, pending] = useActionState(
    saveBirthdaySettingsAction,
    initialState,
  );
  const [period, setPeriod] = useState(values.period);

  return (
    <form action={formAction} className="space-y-4">
      {state.ok ? <Alert variant="success">{t("saved")}</Alert> : null}
      {!state.ok && state.error ? <Alert variant="danger">{state.error}</Alert> : null}
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField id="birthday-period" label={t("period")}>
          <Select
            id="birthday-period"
            name="period"
            value={period}
            onChange={(event) => setPeriod(event.target.value)}
          >
            {periods.map((option) => (
              <option key={option} value={option}>
                {t(`periods.${option}`)}
              </option>
            ))}
          </Select>
        </FormField>
        <FormField
          id="birthday-times"
          label={t("times")}
          hint={t("timesHint", { max: maxTimes })}
        >
          <Input
            id="birthday-times"
            name="times"
            type="number"
            min={1}
            max={maxTimes}
            defaultValue={values.times}
            disabled={period === "visit"}
            aria-describedby="birthday-times-hint"
          />
        </FormField>
      </div>
      {/* A disabled input is not submitted; keep a valid value for "every visit". */}
      {period === "visit" ? <input type="hidden" name="times" value="1" /> : null}
      <p className="text-muted-foreground text-sm">{t(`explain.${period}`)}</p>
      <Button type="submit" disabled={pending} aria-busy={pending}>
        {pending ? tCommon("loading") : tCommon("save")}
      </Button>
    </form>
  );
}
