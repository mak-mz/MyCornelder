"use client";

import { Languages, RotateCcw } from "lucide-react";
import { useTranslations } from "next-intl";
import { useActionState } from "react";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import type { ActionResult } from "@/lib/actions";
import { saveTranslationAction } from "@/modules/translations/actions";

const initialState: ActionResult = { ok: false, error: "" };

/** Fields shown as multi-line text areas; the rest are single-line inputs. */
const LONG_FIELDS = new Set(["body", "description", "summary", "subtitle"]);

export interface TranslationFormProps {
  type: string;
  id: string;
  fields: readonly string[];
  source: Record<string, string>;
  english: Record<string, string>;
  isEdited: boolean;
  isOutdated: boolean;
  enabled: boolean;
}

/**
 * English version of one record. Starts from the automatic translation; saving
 * marks it as edited by a person, so later automatic runs leave it alone.
 */
export function TranslationForm({
  type,
  id,
  fields,
  source,
  english,
  isEdited,
  isOutdated,
  enabled,
}: TranslationFormProps) {
  const t = useTranslations("translation");
  const [state, formAction, pending] = useActionState(
    saveTranslationAction.bind(null, type, id),
    initialState,
  );
  const hasEnglish = Object.values(english).some((value) => value.trim() !== "");

  return (
    <form action={formAction} className="space-y-4">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <Languages className="text-accent size-4" aria-hidden="true" />
        {isEdited ? (
          <Badge variant="info">{t("status.edited")}</Badge>
        ) : hasEnglish ? (
          <Badge variant="success">{t("status.automatic")}</Badge>
        ) : (
          <Badge variant="neutral">
            {enabled ? t("status.pending") : t("status.off")}
          </Badge>
        )}
      </div>
      {isOutdated ? <Alert variant="warning">{t("outdated")}</Alert> : null}
      {state.ok ? <Alert variant="success">{t("saved")}</Alert> : null}
      {!state.ok && state.error ? <Alert variant="danger">{state.error}</Alert> : null}

      {fields.map((field) => {
        const inputId = `translation-${field}`;
        const long = LONG_FIELDS.has(field);
        const original = source[field];
        return (
          <FormField
            key={field}
            id={inputId}
            label={t(`fields.${field}`)}
            hint={original ? t("original", { text: original.slice(0, 160) }) : undefined}
          >
            {long ? (
              <Textarea
                id={inputId}
                name={field}
                defaultValue={english[field] ?? ""}
                rows={field === "body" ? 10 : 3}
                aria-describedby={original ? `${inputId}-hint` : undefined}
              />
            ) : (
              <Input
                id={inputId}
                name={field}
                defaultValue={english[field] ?? ""}
                aria-describedby={original ? `${inputId}-hint` : undefined}
              />
            )}
          </FormField>
        );
      })}

      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={pending} aria-busy={pending}>
          {t("save")}
        </Button>
        {isEdited ? (
          <Button type="submit" name="reset" value="1" variant="ghost" disabled={pending}>
            <RotateCcw aria-hidden="true" />
            {t("reset")}
          </Button>
        ) : null}
      </div>
      <p className="text-muted-foreground text-xs">{t("hint")}</p>
    </form>
  );
}
