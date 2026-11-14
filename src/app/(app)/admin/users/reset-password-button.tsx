"use client";

import { KeyRound } from "lucide-react";
import { useTranslations } from "next-intl";
import { useActionState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import type { ActionResult } from "@/lib/actions";
import { type UserActionData, resetPasswordAction } from "@/modules/admin/users/actions";
import { TemporaryPasswordAlert } from "./temporary-password-alert";

const initialState: ActionResult<UserActionData> = { ok: false, error: "" };

export function ResetPasswordButton({ userId }: { userId: string }) {
  const t = useTranslations("admin.users");
  const [state, formAction, pending] = useActionState(
    () => resetPasswordAction(userId),
    initialState,
  );

  return (
    <div className="space-y-3">
      {state.ok && state.data.temporaryPassword ? (
        <TemporaryPasswordAlert password={state.data.temporaryPassword} />
      ) : null}
      {!state.ok && state.error ? <Alert variant="danger">{state.error}</Alert> : null}
      <form
        action={formAction}
        onSubmit={(event) => {
          if (!window.confirm(t("resetConfirm"))) event.preventDefault();
        }}
      >
        <Button type="submit" variant="secondary" disabled={pending} aria-busy={pending}>
          <KeyRound aria-hidden="true" />
          {t("resetPassword")}
        </Button>
      </form>
    </div>
  );
}
