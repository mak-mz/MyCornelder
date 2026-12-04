"use client";

import { useTranslations } from "next-intl";
import { useActionState, useMemo, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { FormField, fieldControlProps } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import type { ActionResult } from "@/lib/actions";
import { cn } from "@/lib/utils";
import type { Locale } from "@/i18n/request";
import { saveMyCardAction } from "@/modules/cards/actions";
import type { FieldDef } from "@/modules/cards/schemas";
import { type CardRecord, resolveRecord } from "@/modules/cards/view";
import { PublicCardView } from "./public-card-view";
import { WalletPassPreview } from "./wallet-pass-preview";

interface MyCardEditorProps {
  record: CardRecord;
  locale: Locale;
  /** Fields the holder may fill in (`editableFields`). */
  editable: readonly FieldDef[];
  canEdit: boolean;
  /** Label of every required field, to name the ones still empty. */
  requiredLabels: Readonly<Record<string, string>>;
}

type PreviewMode = "web" | "wallet";

const initialState: ActionResult = { ok: false, error: "" };

function savedValue(record: CardRecord, field: FieldDef): string {
  const overrides = record.overrides as Record<string, unknown> | null;
  const saved = overrides?.[field.key];
  return typeof saved === "string" ? saved : (field.defaultValue ?? "");
}

/** The holder's editable fields beside a live preview of the card and passes. */
export function MyCardEditor({
  record,
  locale,
  editable,
  canEdit,
  requiredLabels,
}: MyCardEditorProps) {
  const t = useTranslations("myCard");
  const tPublic = useTranslations("cardPublic");
  const tApp = useTranslations("app");
  const [state, formAction, pending] = useActionState(saveMyCardAction, initialState);
  const [mode, setMode] = useState<PreviewMode>("web");
  const [values, setValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(editable.map((field) => [field.key, savedValue(record, field)])),
  );

  const preview = useMemo(() => {
    const overrides = { ...(record.overrides as Record<string, string>), ...values };
    return resolveRecord({ ...record, overrides }, locale);
  }, [record, values, locale]);
  const errors = state.ok ? undefined : state.fieldErrors;
  const missing = preview?.missingRequired.map((key) => requiredLabels[key] ?? key) ?? [];

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
      <form action={formAction} className="space-y-4">
        <div>
          <h2 className="text-base font-semibold">{t("edit.title")}</h2>
          <p className="text-muted-foreground text-sm">{t("edit.description")}</p>
        </div>
        {state.ok ? <Alert variant="success">{t("edit.saved")}</Alert> : null}
        {!state.ok && state.error ? <Alert variant="danger">{state.error}</Alert> : null}
        {editable.length === 0 ? (
          <p className="text-muted-foreground text-sm">{t("edit.none")}</p>
        ) : (
          editable.map((field) => {
            const fieldErrors = errors?.[field.key]?.map((code) =>
              t.has(`fieldErrors.${code}`) ? t(`fieldErrors.${code}`) : code,
            );
            return (
              <FormField
                key={field.key}
                id={`field-${field.key}`}
                label={field.label[locale]}
                required={field.required}
                errors={fieldErrors}
              >
                <Input
                  name={`field.${field.key}`}
                  value={values[field.key] ?? ""}
                  disabled={!canEdit}
                  inputMode={
                    field.type === "phone"
                      ? "tel"
                      : field.type === "url"
                        ? "url"
                        : undefined
                  }
                  onChange={(event) =>
                    setValues((current) => ({
                      ...current,
                      [field.key]: event.target.value,
                    }))
                  }
                  {...fieldControlProps(`field-${field.key}`, fieldErrors)}
                />
              </FormField>
            );
          })
        )}
        {editable.length > 0 && canEdit ? (
          <Button type="submit" disabled={pending}>
            {t("edit.save")}
          </Button>
        ) : null}
        <p className="text-sm">
          <a href="/profile" className="text-primary underline-offset-4 hover:underline">
            {t("edit.profileLink")}
          </a>
        </p>
      </form>

      <section aria-labelledby="card-preview-title" className="space-y-4">
        <div className="flex items-center justify-between gap-4">
          <h2 id="card-preview-title" className="text-base font-semibold">
            {t("preview.title")}
          </h2>
          <div
            role="group"
            aria-label={t("preview.mode")}
            className="bg-surface-muted inline-flex rounded-md p-1 text-sm"
          >
            {(["web", "wallet"] as const).map((option) => (
              <button
                key={option}
                type="button"
                aria-pressed={mode === option}
                onClick={() => setMode(option)}
                className={cn(
                  "rounded px-3 py-1",
                  mode === option ? "bg-surface font-medium shadow-sm" : "opacity-70",
                )}
              >
                {t(`preview.${option}`)}
              </button>
            ))}
          </div>
        </div>
        {missing.length > 0 ? (
          <Alert variant="warning">
            {t("preview.missing", { fields: missing.join(", ") })}
          </Alert>
        ) : null}
        {preview && mode === "web" ? (
          <div className="bg-surface-muted rounded-xl">
            <PublicCardView
              card={preview.card}
              locale={locale}
              isOwner={false}
              showLanguageSwitch={false}
              labels={{
                saveContact: tPublic("saveContact"),
                language: tPublic("language"),
                ownerNotice: tPublic("ownerNotice"),
                qrPng: tPublic("qrPng"),
                qrSvg: tPublic("qrSvg"),
                walletHint: tPublic("walletHint"),
                company: tApp("company"),
              }}
            />
          </div>
        ) : null}
        {preview && mode === "wallet" ? (
          <WalletPassPreview
            card={preview.card}
            locale={locale}
            qrSrc={`/api/cards/${record.slug}/qr.svg`}
          />
        ) : null}
      </section>
    </div>
  );
}
