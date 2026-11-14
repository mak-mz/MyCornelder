"use client";

import { useTranslations } from "next-intl";
import { useActionState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import type { ActionResult } from "@/lib/actions";
import { saveSettingsAction } from "@/modules/admin/actions";

interface SettingsFormProps {
  values: Record<string, boolean>;
}

const initialState: ActionResult = { ok: false, error: "" };

export function SettingsForm({ values }: SettingsFormProps) {
  const t = useTranslations("admin.settings");
  const tCommon = useTranslations("common");
  const [state, formAction, pending] = useActionState(saveSettingsAction, initialState);

  return (
    <form action={formAction} className="space-y-5">
      {state.ok ? <Alert variant="success">{t("saved")}</Alert> : null}
      {!state.ok && state.error ? <Alert variant="danger">{state.error}</Alert> : null}
      {Object.entries(values).map(([key, value]) => {
        const messageKey = key.replace(".", "_");
        return (
          <Checkbox
            key={key}
            id={key}
            name={key}
            defaultChecked={value}
            label={t(`keys.${messageKey}.label`)}
            description={t(`keys.${messageKey}.description`)}
          />
        );
      })}
      <Button type="submit" disabled={pending} aria-busy={pending}>
        {pending ? tCommon("loading") : tCommon("save")}
      </Button>
    </form>
  );
}
