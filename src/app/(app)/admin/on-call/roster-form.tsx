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
import { saveRosterAction } from "@/modules/oncall/actions";

const initialState: ActionResult = { ok: false, error: "" };

export interface RosterFormValues {
  id?: string;
  weekStart: string;
  weekEnd: string;
  notes: string;
  media: MediaValue | null;
}

/** Publishes (or corrects) one week's on-call table. */
export function RosterForm({ values }: { values: RosterFormValues }) {
  const t = useTranslations("admin.onCall");
  const [state, formAction, pending] = useActionState(saveRosterAction, initialState);
  const errors = state.ok ? undefined : state.fieldErrors;
  const fieldError = (name: string) =>
    errors?.[name]?.map((code) => (t.has(`errors.${code}`) ? t(`errors.${code}`) : code));

  return (
    <form action={formAction} className="space-y-4" key={values.id ?? "new"}>
      {values.id ? <input type="hidden" name="rosterId" value={values.id} /> : null}
      {!state.ok && state.error ? <Alert variant="danger">{state.error}</Alert> : null}
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField
          id="roster-start"
          label={t("fields.weekStart")}
          required
          errors={fieldError("weekStart")}
        >
          <Input
            name="weekStart"
            type="date"
            defaultValue={values.weekStart}
            required
            {...fieldControlProps("roster-start", errors?.weekStart)}
          />
        </FormField>
        <FormField
          id="roster-end"
          label={t("fields.weekEnd")}
          required
          errors={fieldError("weekEnd")}
        >
          <Input
            name="weekEnd"
            type="date"
            defaultValue={values.weekEnd}
            required
            {...fieldControlProps("roster-end", errors?.weekEnd)}
          />
        </FormField>
      </div>
      <MediaField
        name="mediaId"
        purpose="onCall"
        label={t("fields.file")}
        allowPdf
        defaultValue={values.media}
      />
      {fieldError("mediaId")?.map((message) => (
        <p key={message} className="text-danger text-sm">
          {message}
        </p>
      ))}
      <FormField id="roster-notes" label={t("fields.notes")} errors={fieldError("notes")}>
        <Textarea
          id="roster-notes"
          name="notes"
          defaultValue={values.notes}
          maxLength={300}
          rows={2}
        />
      </FormField>
      {values.id ? null : (
        <p className="text-muted-foreground text-xs">{t("notifyHint")}</p>
      )}
      <Button type="submit" variant="accent" disabled={pending} aria-busy={pending}>
        {values.id ? t("update") : t("create")}
      </Button>
    </form>
  );
}
