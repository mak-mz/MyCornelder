"use client";

import { Send, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useActionState, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import type { ActionResult } from "@/lib/actions";
import {
  type SentCongratulation,
  sendCongratulationAction,
} from "@/modules/congratulations/actions";
import { MAX_MESSAGE_LENGTH, type Occasion } from "@/modules/congratulations/rules";

const initialState: ActionResult<SentCongratulation> = { ok: false, error: "" };
const SUGGESTIONS = ["one", "two", "three"] as const;

interface CongratulateFormProps {
  recipientId: string;
  firstName: string;
  occasion: Occasion;
  initialMessage: string | null;
  onSent: (count: number) => void;
  onCancel: () => void;
}

/**
 * Short message written inside the spotlight; it is saved on the celebrated
 * person's profile and they are notified.
 */
export function CongratulateForm({
  recipientId,
  firstName,
  occasion,
  initialMessage,
  onSent,
  onCancel,
}: CongratulateFormProps) {
  const t = useTranslations("congratulations");
  const [state, formAction, pending] = useActionState(
    sendCongratulationAction,
    initialState,
  );
  const [message, setMessage] = useState(initialMessage ?? "");
  const textarea = useRef<HTMLTextAreaElement>(null);

  useEffect(() => textarea.current?.focus(), []);
  useEffect(() => {
    if (state.ok) onSent(state.data.count);
  }, [state, onSent]);

  const kind = occasion === "BIRTHDAY" ? "birthday" : "anniversary";

  return (
    <form action={formAction} className="mc-slide-in w-full max-w-md space-y-2 text-left">
      <input type="hidden" name="recipientId" value={recipientId} />
      <input type="hidden" name="occasion" value={occasion} />
      <label htmlFor="congratulation-message" className="text-sm font-medium text-white">
        {t("label", { name: firstName })}
      </label>
      <div className="flex flex-wrap gap-1.5">
        {SUGGESTIONS.map((key) => (
          <button
            key={key}
            type="button"
            onClick={() =>
              setMessage(t(`suggestions.${kind}.${key}`, { name: firstName }))
            }
            className="rounded-full bg-white/15 px-2.5 py-1 text-xs text-white transition-colors hover:bg-white/25"
          >
            {t(`suggestions.${kind}.${key}`, { name: firstName })}
          </button>
        ))}
      </div>
      <textarea
        ref={textarea}
        id="congratulation-message"
        name="message"
        required
        rows={3}
        maxLength={MAX_MESSAGE_LENGTH}
        value={message}
        onChange={(event) => setMessage(event.target.value)}
        placeholder={t("placeholder")}
        className="text-foreground bg-surface focus-visible:ring-accent w-full rounded-lg p-3 text-sm shadow-inner outline-none focus-visible:ring-2"
      />
      {!state.ok && state.error ? (
        <p role="alert" className="rounded-md bg-white/90 px-3 py-2 text-sm text-red-700">
          {state.error}
        </p>
      ) : null}
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs text-white/70">{t("savedOnProfile")}</span>
        <div className="flex gap-2">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={onCancel}
            className="text-white hover:bg-white/15 hover:text-white"
          >
            <X aria-hidden="true" />
            {t("cancel")}
          </Button>
          <Button
            type="submit"
            variant="accent"
            size="sm"
            disabled={pending || message.trim() === ""}
            aria-busy={pending}
          >
            <Send aria-hidden="true" />
            {pending ? t("sending") : t("send")}
          </Button>
        </div>
      </div>
    </form>
  );
}
