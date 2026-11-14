"use client";

import { Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useActionState, useState, useTransition } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { FormField, fieldControlProps } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import type { ActionResult } from "@/lib/actions";
import {
  type UserActionData,
  deleteUserAction,
  setPasswordAction,
} from "@/modules/admin/users/actions";

const initialState: ActionResult<UserActionData> = { ok: false, error: "" };

/** Lets an administrator choose a password for someone, e.g. on the phone with them. */
export function SetPasswordForm({ userId }: { userId: string }) {
  const t = useTranslations("admin.users.setPassword");
  const [state, formAction, pending] = useActionState(
    setPasswordAction.bind(null, userId),
    initialState,
  );
  const errors = state.ok ? undefined : state.fieldErrors;

  return (
    <form action={formAction} className="space-y-3">
      {state.ok ? <Alert variant="success">{t("saved")}</Alert> : null}
      <FormField id="admin-password" label={t("password")} errors={errors?.password}>
        <Input
          name="password"
          type="password"
          autoComplete="new-password"
          required
          {...fieldControlProps("admin-password", errors?.password)}
        />
      </FormField>
      <FormField
        id="admin-password-confirm"
        label={t("confirm")}
        errors={errors?.confirmPassword}
      >
        <Input
          name="confirmPassword"
          type="password"
          autoComplete="new-password"
          required
          {...fieldControlProps("admin-password-confirm", errors?.confirmPassword)}
        />
      </FormField>
      <Checkbox
        id="admin-password-must-change"
        name="mustChange"
        defaultChecked
        label={t("mustChange")}
      />
      <Button type="submit" variant="secondary" disabled={pending} aria-busy={pending}>
        {t("submit")}
      </Button>
    </form>
  );
}

/** Deletes the account after an explicit confirmation. */
export function DeleteUserButton({ userId, name }: { userId: string; name: string }) {
  const t = useTranslations("admin.users.delete");
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");

  return (
    <div className="space-y-2">
      <p className="text-muted-foreground text-xs">{t("hint")}</p>
      <Button
        type="button"
        variant="danger"
        disabled={pending}
        aria-busy={pending}
        onClick={() => {
          if (!window.confirm(t("confirm", { name }))) return;
          startTransition(async () => {
            const result = await deleteUserAction(userId);
            if (result && !result.ok) setError(result.error);
          });
        }}
      >
        <Trash2 aria-hidden="true" />
        {t("submit")}
      </Button>
      {error ? <Alert variant="danger">{error}</Alert> : null}
    </div>
  );
}
