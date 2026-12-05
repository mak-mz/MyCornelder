"use client";

import { useTranslations } from "next-intl";
import { useActionState, useMemo, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import type { ActionResult } from "@/lib/actions";
import { cn } from "@/lib/utils";
import type { Locale } from "@/i18n/request";
import { type SavedTemplate, saveTemplateAction } from "@/modules/cards/template-actions";
import { type TemplateDraft, validateDraft } from "@/modules/cards/template-designer";
import {
  BrandSection,
  GeneralSection,
  type Option,
  QrSection,
  type SectionProps,
  WalletSection,
} from "./designer-sections";
import { FieldsEditor } from "./fields-editor";
import { TemplatePreview } from "./template-preview";

const SECTIONS = ["general", "brand", "fields", "wallet", "qr"] as const;
type Section = (typeof SECTIONS)[number];

/** The draft paths each section edits, to mark the sections with problems. */
function sectionOf(path: string): Section {
  const head = path.split(".")[0];
  return (SECTIONS as readonly string[]).includes(head) ? (head as Section) : "general";
}

interface TemplateDesignerProps {
  templateId: string;
  version: number;
  initial: TemplateDraft;
  /** Saved as the default: it stays so until another template takes over. */
  savedDefault: boolean;
  locale: Locale;
  departments: readonly Option[];
  locations: readonly Option[];
}

const initialState: ActionResult<SavedTemplate> = { ok: false, error: "" };

/** Edits a template beside a live preview; saves the whole draft at once. */
export function TemplateDesigner(props: TemplateDesignerProps) {
  const t = useTranslations("adminCards.templates");
  const [draft, setDraft] = useState<TemplateDraft>(props.initial);
  const [section, setSection] = useState<Section>("general");
  const [state, formAction, pending] = useActionState(saveTemplateAction, initialState);
  const [version, setVersion] = useState(props.version);
  const [lastState, setLastState] = useState(state);
  // The last save's outcome shows until the next edit.
  const [showResult, setShowResult] = useState(false);
  if (state !== lastState) {
    setLastState(state);
    setShowResult(true);
    if (state.ok) setVersion(state.data.version);
  }
  const editDraft = (next: TemplateDraft) => {
    setDraft(next);
    setShowResult(false);
  };

  const validation = useMemo(() => validateDraft(draft), [draft]);
  // The preview keeps the last valid draft while a section has a problem.
  const [previewDraft, setPreviewDraft] = useState<TemplateDraft>(props.initial);
  if (validation.ok && validation.value !== previewDraft)
    setPreviewDraft(validation.value);
  const errors = validation.ok ? {} : validation.errors;
  const errorCount = Object.keys(errors).length;
  const errorFor = (path: string): string | undefined => {
    const code = errors[path];
    if (!code) return undefined;
    return t.has(`codes.${code}`) ? t(`codes.${code}`) : t("codes.invalid");
  };
  const sectionErrors = (name: Section) =>
    Object.keys(errors).filter((path) => sectionOf(path) === name).length;
  const sectionProps: SectionProps = { draft, onChange: editDraft, errorFor };

  return (
    <div className="grid gap-8 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      <form action={formAction} className="space-y-5">
        <input type="hidden" name="templateId" value={props.templateId} />
        <input type="hidden" name="version" value={version} />
        <input type="hidden" name="draft" value={JSON.stringify(draft)} />

        <div
          role="group"
          aria-label={t("designer.sections")}
          className="bg-surface-muted flex flex-wrap gap-1 rounded-md p-1 text-sm"
        >
          {SECTIONS.map((name) => {
            const count = sectionErrors(name);
            return (
              <button
                key={name}
                type="button"
                aria-pressed={section === name}
                onClick={() => setSection(name)}
                className={cn(
                  "rounded px-3 py-1.5",
                  section === name ? "bg-surface font-medium shadow-sm" : "opacity-80",
                )}
              >
                {t(`sections.${name}`)}
                {count > 0 ? (
                  <>
                    <span aria-hidden="true" className="text-danger ml-1.5 font-semibold">
                      ({count})
                    </span>
                    <span className="sr-only">
                      {t("designer.sectionProblems", { count })}
                    </span>
                  </>
                ) : null}
              </button>
            );
          })}
        </div>

        {section === "general" ? (
          <GeneralSection
            {...sectionProps}
            savedDefault={props.savedDefault}
            departments={props.departments}
            locations={props.locations}
          />
        ) : null}
        {section === "brand" ? <BrandSection {...sectionProps} /> : null}
        {section === "fields" ? <FieldsEditor {...sectionProps} /> : null}
        {section === "wallet" ? <WalletSection {...sectionProps} /> : null}
        {section === "qr" ? <QrSection {...sectionProps} /> : null}

        <div className="border-border space-y-3 border-t pt-4">
          <div aria-live="polite">{showResult ? <SaveResult state={state} /> : null}</div>
          {errorCount > 0 ? (
            <p className="text-danger text-sm">
              {t("designer.problems", { count: errorCount })}
            </p>
          ) : null}
          <Button type="submit" disabled={pending || errorCount > 0} aria-busy={pending}>
            {t("designer.save")}
          </Button>
        </div>
      </form>

      <div className="xl:sticky xl:top-6 xl:self-start">
        <TemplatePreview draft={previewDraft} locale={props.locale} />
      </div>
    </div>
  );
}

/** The outcome of the last save; a version conflict offers to reload the saved template. */
function SaveResult({ state }: { state: ActionResult<SavedTemplate> }) {
  const t = useTranslations("adminCards.templates");
  if (state.ok) return <Alert variant="success">{t("designer.saved")}</Alert>;
  if (!state.error) return null;
  const stale = state.error === t("errors.changed");
  return (
    <Alert variant="danger">
      <span>{state.error}</span>
      {stale ? (
        <Button
          type="button"
          variant="secondary"
          className="mt-2 block"
          onClick={() => window.location.reload()}
        >
          {t("designer.reload")}
        </Button>
      ) : null}
    </Alert>
  );
}
