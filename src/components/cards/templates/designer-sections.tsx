"use client";

import { useTranslations } from "next-intl";
import { Checkbox } from "@/components/ui/checkbox";
import { FormField, fieldControlProps } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { contrastRatio, HEX_COLOUR } from "@/modules/cards/colour";
import { CARD_CORNERS, CARD_FONTS, QR_ERROR_CORRECTION } from "@/modules/cards/schemas";
import type { TemplateDraft } from "@/modules/cards/template-designer";
import { ColourField } from "./colour-field";

/** What every designer section receives. */
export interface SectionProps {
  draft: TemplateDraft;
  onChange: (draft: TemplateDraft) => void;
  /** Translated error for a draft path (`brand.textColor`), if any. */
  errorFor: (path: string) => string | undefined;
}

export interface Option {
  id: string;
  name: string;
}

function errorList(message: string | undefined): string[] | undefined {
  return message ? [message] : undefined;
}

function useContrast() {
  const t = useTranslations("adminCards.templates.brand");
  return (foreground: string, background: string): string | undefined =>
    HEX_COLOUR.test(foreground) && HEX_COLOUR.test(background)
      ? t("contrast", { ratio: contrastRatio(foreground, background).toFixed(1) })
      : undefined;
}

export function GeneralSection(
  props: SectionProps & {
    savedDefault: boolean;
    departments: readonly Option[];
    locations: readonly Option[];
  },
) {
  const { draft, onChange, errorFor, savedDefault } = props;
  const t = useTranslations("adminCards.templates.general");
  const nameError = errorList(errorFor("name"));
  return (
    <div className="space-y-4">
      <FormField id="tpl-name" label={t("name")} errors={nameError} required>
        <Input
          {...fieldControlProps("tpl-name", nameError)}
          value={draft.name}
          maxLength={80}
          onChange={(event) => onChange({ ...draft, name: event.target.value })}
        />
      </FormField>
      <Checkbox
        id="tpl-default"
        label={t("isDefault")}
        description={savedDefault ? t("keepDefault") : t("isDefaultHint")}
        checked={draft.isDefault}
        disabled={savedDefault}
        onChange={(event) => onChange({ ...draft, isDefault: event.target.checked })}
      />
      <p className="text-muted-foreground text-sm">{t("assignmentHint")}</p>
      <div className="grid gap-4 sm:grid-cols-2">
        <OptionSelect
          id="tpl-department"
          label={t("department")}
          anyLabel={t("anyDepartment")}
          value={draft.departmentId}
          options={props.departments}
          onChange={(departmentId) => onChange({ ...draft, departmentId })}
        />
        <OptionSelect
          id="tpl-location"
          label={t("location")}
          anyLabel={t("anyLocation")}
          value={draft.locationId}
          options={props.locations}
          onChange={(locationId) => onChange({ ...draft, locationId })}
        />
      </div>
    </div>
  );
}

function OptionSelect(props: {
  id: string;
  label: string;
  anyLabel: string;
  value: string | null;
  options: readonly Option[];
  onChange: (value: string | null) => void;
}) {
  return (
    <FormField id={props.id} label={props.label}>
      <Select
        id={props.id}
        value={props.value ?? ""}
        onChange={(event) => props.onChange(event.target.value || null)}
      >
        <option value="">{props.anyLabel}</option>
        {props.options.map((option) => (
          <option key={option.id} value={option.id}>
            {option.name}
          </option>
        ))}
      </Select>
    </FormField>
  );
}

export function BrandSection({ draft, onChange, errorFor }: SectionProps) {
  const t = useTranslations("adminCards.templates.brand");
  const contrast = useContrast();
  const { brand } = draft;
  const set = (patch: Partial<TemplateDraft["brand"]>) =>
    onChange({ ...draft, brand: { ...brand, ...patch } });
  const colours = [
    "primaryColor",
    "accentColor",
    "textColor",
    "backgroundColor",
  ] as const;
  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        {colours.map((key) => (
          <ColourField
            key={key}
            id={`brand-${key}`}
            label={t(key)}
            value={brand[key]}
            onChange={(value) => set({ [key]: value })}
            error={errorFor(`brand.${key}`)}
            hint={
              key === "textColor"
                ? contrast(brand.textColor, brand.backgroundColor)
                : undefined
            }
          />
        ))}
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField id="brand-font" label={t("font")}>
          <Select
            id="brand-font"
            value={brand.font}
            onChange={(event) =>
              set({ font: event.target.value as TemplateDraft["brand"]["font"] })
            }
          >
            {CARD_FONTS.map((font) => (
              <option key={font} value={font}>
                {t(`fonts.${font}`)}
              </option>
            ))}
          </Select>
        </FormField>
        <FormField id="brand-corner" label={t("corner")}>
          <Select
            id="brand-corner"
            value={brand.corner}
            onChange={(event) =>
              set({ corner: event.target.value as TemplateDraft["brand"]["corner"] })
            }
          >
            {CARD_CORNERS.map((corner) => (
              <option key={corner} value={corner}>
                {t(`corners.${corner}`)}
              </option>
            ))}
          </Select>
        </FormField>
      </div>
    </div>
  );
}

function TextPair(props: {
  idPrefix: string;
  labels: { pt: string; en: string };
  value: { pt: string; en: string } | undefined;
  errors: { pt?: string; en?: string };
  maxLength: number;
  onChange: (value: { pt: string; en: string }) => void;
}) {
  const value = props.value ?? { pt: "", en: "" };
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {(["pt", "en"] as const).map((language) => {
        const id = `${props.idPrefix}-${language}`;
        const errors = errorList(props.errors[language]);
        return (
          <FormField
            key={language}
            id={id}
            label={props.labels[language]}
            errors={errors}
          >
            <Input
              {...fieldControlProps(id, errors)}
              value={value[language]}
              maxLength={props.maxLength}
              onChange={(event) =>
                props.onChange({ ...value, [language]: event.target.value })
              }
            />
          </FormField>
        );
      })}
    </div>
  );
}

export function WalletSection({ draft, onChange, errorFor }: SectionProps) {
  const t = useTranslations("adminCards.templates.wallet");
  const contrast = useContrast();
  const { apple, google } = draft.wallet;
  const setApple = (patch: Partial<typeof apple>) =>
    onChange({ ...draft, wallet: { ...draft.wallet, apple: { ...apple, ...patch } } });
  const setGoogle = (patch: Partial<typeof google>) =>
    onChange({ ...draft, wallet: { ...draft.wallet, google: { ...google, ...patch } } });
  return (
    <div className="space-y-6">
      <fieldset className="space-y-4">
        <legend className="mb-2 font-semibold">{t("apple")}</legend>
        <div className="grid gap-4 sm:grid-cols-3">
          <ColourField
            id="apple-bg"
            label={t("appleBackground")}
            value={apple.backgroundColor}
            onChange={(backgroundColor) => setApple({ backgroundColor })}
            error={errorFor("wallet.apple.backgroundColor")}
          />
          <ColourField
            id="apple-fg"
            label={t("appleForeground")}
            value={apple.foregroundColor}
            onChange={(foregroundColor) => setApple({ foregroundColor })}
            error={errorFor("wallet.apple.foregroundColor")}
            hint={contrast(apple.foregroundColor, apple.backgroundColor)}
          />
          <ColourField
            id="apple-label"
            label={t("appleLabel")}
            value={apple.labelColor}
            onChange={(labelColor) => setApple({ labelColor })}
            error={errorFor("wallet.apple.labelColor")}
            hint={contrast(apple.labelColor, apple.backgroundColor)}
          />
        </div>
      </fieldset>
      <fieldset className="space-y-4">
        <legend className="mb-2 font-semibold">{t("google")}</legend>
        <div className="sm:w-1/2">
          <ColourField
            id="google-bg"
            label={t("googleBackground")}
            value={google.backgroundColor}
            onChange={(backgroundColor) => setGoogle({ backgroundColor })}
            error={errorFor("wallet.google.backgroundColor")}
          />
        </div>
        <TextPair
          idPrefix="google-title"
          labels={{ pt: t("cardTitlePt"), en: t("cardTitleEn") }}
          value={google.cardTitle}
          maxLength={40}
          errors={{
            pt: errorFor("wallet.google.cardTitle.pt"),
            en: errorFor("wallet.google.cardTitle.en"),
          }}
          onChange={(cardTitle) => setGoogle({ cardTitle })}
        />
      </fieldset>
    </div>
  );
}

export function QrSection({ draft, onChange, errorFor }: SectionProps) {
  const t = useTranslations("adminCards.templates.qr");
  const contrast = useContrast();
  const { qr } = draft;
  const set = (patch: Partial<TemplateDraft["qr"]>) =>
    onChange({ ...draft, qr: { ...qr, ...patch } });
  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <ColourField
          id="qr-fg"
          label={t("foreground")}
          value={qr.foregroundColor}
          onChange={(foregroundColor) => set({ foregroundColor })}
          error={errorFor("qr.foregroundColor")}
          hint={contrast(qr.foregroundColor, qr.backgroundColor)}
        />
        <ColourField
          id="qr-bg"
          label={t("background")}
          value={qr.backgroundColor}
          onChange={(backgroundColor) => set({ backgroundColor })}
          error={errorFor("qr.backgroundColor")}
        />
      </div>
      <Checkbox
        id="qr-logo"
        label={t("withLogo")}
        checked={qr.withLogo}
        onChange={(event) =>
          // The logo hides part of the code, so it needs the highest correction.
          set(
            event.target.checked
              ? { withLogo: true, errorCorrection: "H" }
              : { withLogo: false },
          )
        }
      />
      <FormField
        id="qr-correction"
        label={t("errorCorrection")}
        errors={errorList(errorFor("qr.errorCorrection"))}
      >
        <Select
          {...fieldControlProps(
            "qr-correction",
            errorList(errorFor("qr.errorCorrection")),
          )}
          value={qr.errorCorrection}
          onChange={(event) =>
            set({
              errorCorrection: event.target
                .value as TemplateDraft["qr"]["errorCorrection"],
            })
          }
        >
          {QR_ERROR_CORRECTION.map((level) => (
            <option key={level} value={level}>
              {t(`levels.${level}`)}
            </option>
          ))}
        </Select>
      </FormField>
      <p className="text-muted-foreground text-sm">{t("frameHint")}</p>
      <TextPair
        idPrefix="qr-frame"
        labels={{ pt: t("frameTextPt"), en: t("frameTextEn") }}
        value={qr.frameText}
        maxLength={30}
        errors={{ pt: errorFor("qr.frameText.pt"), en: errorFor("qr.frameText.en") }}
        onChange={(frameText) =>
          set({
            frameText: frameText.pt === "" && frameText.en === "" ? undefined : frameText,
          })
        }
      />
    </div>
  );
}
