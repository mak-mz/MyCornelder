"use client";

import { useTranslations } from "next-intl";
import { useActionState } from "react";
import { type MediaValue, MediaField } from "@/components/media/media-field";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { FormField, fieldControlProps } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import type { ActionResult } from "@/lib/actions";
import { saveMenuAction } from "@/modules/meals/actions";

const initialState: ActionResult = { ok: false, error: "" };

export interface MenuFormValues {
  id?: string;
  weekStart: string;
  weekEnd: string;
  notes: string;
  media: MediaValue | null;
}

interface MenuFormProps {
  values: MenuFormValues;
  /** Whether the server reads the dishes from the file by itself. */
  readingEnabled: boolean;
}

/** Publishes one week's menu, or replaces its file. */
export function MenuForm({ values, readingEnabled }: MenuFormProps) {
  const t = useTranslations("admin.menu");
  const [state, formAction, pending] = useActionState(saveMenuAction, initialState);
  const errors = state.ok ? undefined : state.fieldErrors;
  const fieldError = (name: string) =>
    errors?.[name]?.map((code) => (t.has(`errors.${code}`) ? t(`errors.${code}`) : code));

  return (
    <form action={formAction} className="space-y-4" key={values.id ?? "new"}>
      {values.id ? <input type="hidden" name="menuId" value={values.id} /> : null}
      {!state.ok && state.error ? <Alert variant="danger">{state.error}</Alert> : null}
      <MediaField
        name="mediaId"
        purpose="menu"
        label={t("fields.file")}
        allowPdf
        defaultValue={values.media}
      />
      {fieldError("mediaId")?.map((message) => (
        <p key={message} className="text-danger text-sm">
          {message}
        </p>
      ))}
      <p className="text-muted-foreground -mt-2 text-xs">
        {readingEnabled ? t("readHint") : t("readOff")}
      </p>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField
          id="menu-start"
          label={t("fields.weekStart")}
          errors={fieldError("weekStart")}
        >
          <Input
            name="weekStart"
            type="date"
            defaultValue={values.weekStart}
            {...fieldControlProps("menu-start", errors?.weekStart)}
          />
        </FormField>
        <FormField
          id="menu-end"
          label={t("fields.weekEnd")}
          errors={fieldError("weekEnd")}
        >
          <Input
            name="weekEnd"
            type="date"
            defaultValue={values.weekEnd}
            {...fieldControlProps("menu-end", errors?.weekEnd)}
          />
        </FormField>
      </div>
      <FormField id="menu-notes" label={t("fields.notes")} errors={fieldError("notes")}>
        <Textarea
          id="menu-notes"
          name="notes"
          defaultValue={values.notes}
          maxLength={300}
          rows={2}
        />
      </FormField>
      <Button type="submit" variant="accent" disabled={pending} aria-busy={pending}>
        {values.id ? t("update") : t("create")}
      </Button>
    </form>
  );
}
