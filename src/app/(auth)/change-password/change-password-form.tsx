"use client";

import { useTranslations } from "next-intl";
import { useActionState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { FormField, fieldControlProps } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import type { ActionResult } from "@/lib/actions";
import { changePasswordAction } from "@/modules/account/actions";

const initialState: ActionResult = { ok: false, error: "" };

export function ChangePasswordForm() {
  const t = useTranslations("account");
  const [state, formAction, pending] = useActionState(changePasswordAction, initialState);
  const errors = state.ok ? undefined : state.fieldErrors;

  return (
    <form action={formAction} className="space-y-5" noValidate>
      {!state.ok && state.error ? <Alert variant="danger">{state.error}</Alert> : null}
      <FormField
        id="currentPassword"
        label={t("current")}
        required
        errors={errors?.currentPassword}
      >
        <Input
          name="currentPassword"
          type="password"
          autoComplete="current-password"
          required
          {...fieldControlProps("currentPassword", errors?.currentPassword)}
        />
      </FormField>
      <FormField
        id="newPassword"
        label={t("new")}
        required
        errors={errors?.newPassword}
        hint={t("policyHint")}
      >
        <Input
          name="newPassword"
          type="password"
          autoComplete="new-password"
          required
          {...fieldControlProps("newPassword", errors?.newPassword, t("policyHint"))}
        />
      </FormField>
      <FormField
        id="confirmPassword"
        label={t("confirm")}
        required
        errors={errors?.confirmPassword}
      >
        <Input
          name="confirmPassword"
          type="password"
          autoComplete="new-password"
          required
          {...fieldControlProps("confirmPassword", errors?.confirmPassword)}
        />
      </FormField>
      <Button
        type="submit"
        className="w-full"
        size="lg"
        disabled={pending}
        aria-busy={pending}
      >
        {pending ? t("saving") : t("submit")}
      </Button>
    </form>
  );
}
