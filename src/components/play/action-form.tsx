"use client";

import { useTranslations } from "next-intl";
import { type ReactNode, useActionState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button, type ButtonProps } from "@/components/ui/button";
import type { ActionResult } from "@/lib/actions";
import { cn } from "@/lib/utils";

type FormAction = (previous: ActionResult, formData: FormData) => Promise<ActionResult>;

interface PlayActionFormProps {
  action: FormAction;
  submitLabel: string;
  /** Shown after a successful save (forms that redirect never show it). */
  successMessage?: string;
  variant?: ButtonProps["variant"];
  size?: ButtonProps["size"];
  className?: string;
  children: ReactNode;
}

const initialState: ActionResult = { ok: false, error: "" };

/**
 * Shared form shell for CdM Play administration: runs a server action with
 * useActionState and shows its outcome, including per-field messages.
 */
export function PlayActionForm({
  action,
  submitLabel,
  successMessage,
  variant = "primary",
  size = "md",
  className,
  children,
}: PlayActionFormProps) {
  const t = useTranslations("common");
  const [state, formAction, pending] = useActionState(action, initialState);
  const fieldMessages = state.ok ? [] : Object.values(state.fieldErrors ?? {}).flat();

  return (
    <form action={formAction} className={cn("space-y-4", className)}>
      {state.ok && successMessage ? (
        <Alert variant="success">{successMessage}</Alert>
      ) : null}
      {!state.ok && state.error ? (
        <Alert variant="danger" title={state.error}>
          {fieldMessages.length > 0 ? (
            <ul className="list-disc pl-4">
              {fieldMessages.map((message) => (
                <li key={message}>{message}</li>
              ))}
            </ul>
          ) : null}
        </Alert>
      ) : null}
      {children}
      <Button
        type="submit"
        variant={variant}
        size={size}
        disabled={pending}
        aria-busy={pending}
      >
        {pending ? t("loading") : submitLabel}
      </Button>
    </form>
  );
}
