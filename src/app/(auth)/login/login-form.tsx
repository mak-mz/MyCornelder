"use client";

import { useTranslations } from "next-intl";
import { useActionState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { type LoginErrorCode, type LoginState, loginAction } from "./actions";
import { WelcomeOverlay } from "./welcome-overlay";

interface LoginFormProps {
  callbackUrl: string;
}

const ERROR_KEYS: Record<
  LoginErrorCode,
  "invalidCredentials" | "rateLimited" | "accountLocked" | "generic"
> = {
  invalid_credentials: "invalidCredentials",
  rate_limited: "rateLimited",
  account_locked: "accountLocked",
  generic: "generic",
};

export function LoginForm({ callbackUrl }: LoginFormProps) {
  const t = useTranslations("auth");
  const [state, formAction, pending] = useActionState<LoginState, FormData>(
    loginAction,
    {},
  );

  if (state.redirectTo) {
    return <WelcomeOverlay redirectTo={state.redirectTo} statement={state.statement} />;
  }

  return (
    <form action={formAction} className="space-y-5" noValidate>
      <input type="hidden" name="callbackUrl" value={callbackUrl} />

      {state.error ? (
        <Alert variant="danger">{t(`errors.${ERROR_KEYS[state.error]}`)}</Alert>
      ) : null}

      <div className="space-y-2">
        <Label htmlFor="email">{t("email")}</Label>
        <Input
          id="email"
          name="email"
          type="email"
          autoComplete="username"
          inputMode="email"
          placeholder={t("emailPlaceholder")}
          required
          aria-invalid={state.error === "invalid_credentials" || undefined}
        />
      </div>

      <div className="space-y-2">
        <Label htmlFor="password">{t("password")}</Label>
        <Input
          id="password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
          aria-invalid={state.error === "invalid_credentials" || undefined}
        />
      </div>

      <Button
        type="submit"
        className="w-full"
        size="lg"
        disabled={pending}
        aria-busy={pending}
      >
        {pending ? t("signingIn") : t("signIn")}
      </Button>
    </form>
  );
}
