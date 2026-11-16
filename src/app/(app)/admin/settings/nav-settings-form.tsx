"use client";

import { useTranslations } from "next-intl";
import { useActionState } from "react";
import { HIDEABLE_NAV_KEYS, type NavLabelKey } from "@/components/layout/nav-items";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import type { ActionResult } from "@/lib/actions";
import { saveNavSettingsAction } from "@/modules/admin/actions";

const initialState: ActionResult = { ok: false, error: "" };

/** Which menu items everyone sees: ticked is shown, unticked is hidden. */
export function NavSettingsForm({ hidden }: { hidden: readonly NavLabelKey[] }) {
  const t = useTranslations("admin.settings.nav");
  const tNav = useTranslations("nav");
  const tCommon = useTranslations("common");
  const [state, formAction, pending] = useActionState(
    saveNavSettingsAction,
    initialState,
  );

  return (
    <form action={formAction} className="space-y-4">
      {state.ok ? <Alert variant="success">{t("saved")}</Alert> : null}
      {!state.ok && state.error ? <Alert variant="danger">{state.error}</Alert> : null}
      <p className="text-muted-foreground text-sm">{t("description")}</p>
      <div className="grid gap-3 sm:grid-cols-2">
        {HIDEABLE_NAV_KEYS.map((key) => (
          <Checkbox
            key={key}
            id={`nav-${key}`}
            name="visible"
            value={key}
            defaultChecked={!hidden.includes(key)}
            label={tNav(key)}
          />
        ))}
      </div>
      <p className="text-muted-foreground text-xs">{t("adminNote")}</p>
      <Button type="submit" disabled={pending} aria-busy={pending}>
        {pending ? tCommon("loading") : tCommon("save")}
      </Button>
    </form>
  );
}
