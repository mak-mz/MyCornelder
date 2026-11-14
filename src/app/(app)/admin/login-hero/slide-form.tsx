"use client";

import { useTranslations } from "next-intl";
import { useActionState, useState } from "react";
import { MediaField } from "@/components/media/media-field";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import type { ActionResult } from "@/lib/actions";
import { createSlideAction } from "@/modules/login-slides/actions";

const initialState: ActionResult = { ok: false, error: "" };

/** Adds a photo or short WebM video to the sign-in carousel. */
export function SlideForm() {
  const t = useTranslations("admin.loginHero");
  const [state, formAction, pending] = useActionState(createSlideAction, initialState);
  // A new key resets the media field after each successful save.
  const [formKey, setFormKey] = useState(0);
  const [lastState, setLastState] = useState(state);
  if (state !== lastState) {
    setLastState(state);
    if (state.ok) setFormKey((key) => key + 1);
  }

  return (
    <form key={formKey} action={formAction} className="space-y-4">
      {state.ok ? <Alert variant="success">{t("added")}</Alert> : null}
      {!state.ok && state.error ? <Alert variant="danger">{state.error}</Alert> : null}
      <MediaField name="mediaId" purpose="loginSlide" label={t("media")} allowVideo />
      <FormField id="slide-title" label={t("slideTitle")}>
        <Input id="slide-title" name="title" maxLength={120} />
      </FormField>
      <FormField id="slide-subtitle" label={t("slideSubtitle")}>
        <Input id="slide-subtitle" name="subtitle" maxLength={240} />
      </FormField>
      <Button type="submit" disabled={pending} aria-busy={pending}>
        {t("save")}
      </Button>
    </form>
  );
}
