"use client";

import { useTranslations } from "next-intl";
import { useActionState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import type { ActionResult } from "@/lib/actions";
import { updateRolePermissionsAction } from "@/modules/admin/actions";

interface RolePermissionsFormProps {
  roleKey: string;
  locked: boolean;
  granted: string[];
  groups: { resource: string; permissions: { key: string; description: string }[] }[];
}

const initialState: ActionResult = { ok: false, error: "" };

export function RolePermissionsForm({
  roleKey,
  locked,
  granted,
  groups,
}: RolePermissionsFormProps) {
  const t = useTranslations("admin.roles");
  const tCommon = useTranslations("common");
  const [state, formAction, pending] = useActionState(
    updateRolePermissionsAction,
    initialState,
  );

  return (
    <form action={formAction} className="space-y-4">
      <input type="hidden" name="roleKey" value={roleKey} />
      {state.ok ? <Alert variant="success">{t("saved")}</Alert> : null}
      {!state.ok && state.error ? <Alert variant="danger">{state.error}</Alert> : null}
      {locked ? <p className="text-muted-foreground text-xs">{t("lockedHint")}</p> : null}
      <fieldset disabled={locked} className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        <legend className="sr-only">{t("permissions")}</legend>
        {groups.map((group) => (
          <div key={group.resource} className="space-y-1.5">
            <p className="text-muted-foreground text-xs font-semibold uppercase">
              {group.resource}
            </p>
            {group.permissions.map((permission) => (
              <label key={permission.key} className="flex items-start gap-2 text-sm">
                <input
                  type="checkbox"
                  name="permissions"
                  value={permission.key}
                  defaultChecked={locked || granted.includes(permission.key)}
                  className="accent-accent mt-0.5 size-4"
                />
                <span>
                  <code className="text-xs">{permission.key}</code>
                  <span className="text-muted-foreground block text-xs">
                    {permission.description}
                  </span>
                </span>
              </label>
            ))}
          </div>
        ))}
      </fieldset>
      {!locked ? (
        <Button type="submit" disabled={pending} aria-busy={pending}>
          {pending ? tCommon("loading") : tCommon("save")}
        </Button>
      ) : null}
    </form>
  );
}
