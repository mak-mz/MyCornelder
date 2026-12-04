import { z } from "zod";
import {
  HEX_COLOUR,
  LABEL_MIN_CONTRAST,
  QR_MIN_CONTRAST,
  TEXT_MIN_CONTRAST,
  contrastRatio,
} from "./colour";

/**
 * Shapes of the JSON columns on `CardTemplate` and `BusinessCard.overrides`.
 * Every read and write of those columns goes through these schemas (ADR-026).
 */

export const MAX_FIELDS = 30;
export const MAX_VALUE_LENGTH = 200;
const MIN_PHONE_DIGITS = 6;

/** Where a field's value comes from. Anything else is refused, so a template can never expose e.g. a password hash. */
export const FIELD_SOURCES = [
  "profile.displayName",
  "profile.firstName",
  "profile.lastName",
  "profile.jobTitle",
  "profile.mobilePhone",
  "profile.phoneExt",
  "user.email",
  "department.name",
  "location.name",
  "custom",
] as const;
export type FieldSource = (typeof FIELD_SOURCES)[number];

export const FIELD_TYPES = ["text", "phone", "email", "url"] as const;
export type FieldType = (typeof FIELD_TYPES)[number];

/** The only type each non-custom source may use, so validation can't be switched off by retyping. */
const SOURCE_TYPE: Readonly<Record<Exclude<FieldSource, "custom">, FieldType>> = {
  "profile.displayName": "text",
  "profile.firstName": "text",
  "profile.lastName": "text",
  "profile.jobTitle": "text",
  "profile.mobilePhone": "phone",
  "profile.phoneExt": "text",
  "user.email": "email",
  "department.name": "text",
  "location.name": "text",
};

/** The type a non-custom source must use. */
export function sourceType(source: Exclude<FieldSource, "custom">): FieldType {
  return SOURCE_TYPE[source];
}

/**
 * Who may change a field: nobody (`locked`), administrators, or the employee too.
 * Only `custom` fields can be editable; profile, account and organisation data
 * is changed where it lives (the profile), never overridden on the card.
 */
export const FIELD_EDIT = ["locked", "admin", "employee"] as const;
export type FieldEdit = (typeof FIELD_EDIT)[number];
export type Editor = "admin" | "employee";

/** Profile privacy flags (see `src/modules/directory/privacy.ts`) and the source each one guards. */
export const FIELD_PRIVACY = ["showMobilePhone"] as const;
const PRIVACY_SOURCE: Readonly<Record<(typeof FIELD_PRIVACY)[number], FieldSource>> = {
  showMobilePhone: "profile.mobilePhone",
};

/** The privacy flag that guards a source, if any (the field must carry it). */
export function privacyFor(
  source: FieldSource,
): (typeof FIELD_PRIVACY)[number] | undefined {
  const entry = Object.entries(PRIVACY_SOURCE).find(([, guarded]) => guarded === source);
  return entry?.[0] as (typeof FIELD_PRIVACY)[number] | undefined;
}

export const CARD_FONTS = ["dax", "fira-sans"] as const;
export const CARD_CORNERS = ["square", "rounded"] as const;
export const QR_ERROR_CORRECTION = ["L", "M", "Q", "H"] as const;

const colour = z
  .string()
  .regex(HEX_COLOUR, { message: "invalid_colour" })
  .transform((value) => value.toUpperCase());

/** A `MediaAsset` id. Existence, image type and public use are checked where it is resolved. */
const mediaId = z.string().regex(/^c[a-z0-9]{20,30}$/, { message: "invalid_media_id" });

/** Template text shown on cards and passes: never control or format characters (see `UNSAFE_CHARS`). */
export const safeText = (max: number) =>
  z
    .string()
    .trim()
    .min(1)
    .max(max)
    .refine((value) => !UNSAFE_CHARS.test(value), { message: "invalid_chars" });

const localisedText = (max: number) =>
  z.object({
    pt: safeText(max),
    en: safeText(max),
  });

/**
 * Characters never allowed in a card value: control characters (C0, DEL, C1),
 * which would inject vCard and pass properties, and format characters (bidi
 * overrides, zero-width), which could spoof a name on the public page.
 */
export const UNSAFE_CHARS = /[\p{Cc}\p{Cf}\u2028\u2029]/u;
const PHONE = /^\+?[0-9 ()-]{6,20}$/;
const EMAIL = z.email();

function isSafeHttpsUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && url.username === "" && url.password === "";
  } catch {
    return false;
  }
}

const TYPE_CHECKS: Readonly<Record<FieldType, (value: string) => string | null>> = {
  text: () => null,
  phone: (value) =>
    PHONE.test(value) && value.replace(/\D/g, "").length >= MIN_PHONE_DIGITS
      ? null
      : "invalid_phone",
  email: (value) => (EMAIL.safeParse(value).success ? null : "invalid_email"),
  url: (value) => (isSafeHttpsUrl(value) ? null : "invalid_url"),
};

/** Validates a trimmed value for a field type. An empty string passes here (it clears the value). */
export function valueError(type: FieldType, value: string): string | null {
  if ([...value].length > MAX_VALUE_LENGTH) return "too_long";
  if (UNSAFE_CHARS.test(value)) return "invalid_chars";
  if (value === "") return null;
  return TYPE_CHECKS[type](value);
}

const showSchema = z.object({
  web: z.boolean(),
  vcard: z.boolean(),
  appleFront: z.boolean(),
  appleBack: z.boolean(),
  google: z.boolean(),
});

const fieldKey = z
  .string()
  .regex(/^[a-zA-Z][a-zA-Z0-9]{0,39}$/, { message: "invalid_key" })
  .refine((key) => !(key in Object.prototype), { message: "reserved_key" });

export const fieldDefSchema = z
  .object({
    key: fieldKey,
    source: z.enum(FIELD_SOURCES),
    type: z.enum(FIELD_TYPES),
    label: localisedText(40),
    edit: z.enum(FIELD_EDIT),
    required: z.boolean(),
    privacy: z.enum(FIELD_PRIVACY).optional(),
    defaultValue: z.string().trim().max(MAX_VALUE_LENGTH).optional(),
    show: showSchema,
  })
  .superRefine((field, ctx) => {
    const issue = (message: string, path: string): void =>
      ctx.addIssue({ code: "custom", message, path: [path] });
    const isCustom = field.source === "custom";

    if (field.source !== "custom" && field.type !== SOURCE_TYPE[field.source]) {
      issue("type_mismatch", "type");
    }
    if (!isCustom && field.edit !== "locked") issue("source_not_editable", "edit");
    if (field.defaultValue !== undefined && !isCustom)
      issue("default_only_on_custom", "defaultValue");
    if (isCustom && field.edit === "locked" && !field.defaultValue) {
      issue("locked_custom_needs_default", "defaultValue");
    }
    if (field.defaultValue) {
      const error = valueError(field.type, field.defaultValue);
      if (error) issue(error, "defaultValue");
    }

    const guarded = Object.entries(PRIVACY_SOURCE).find(
      ([, source]) => source === field.source,
    );
    if (guarded && field.privacy !== guarded[0]) issue("privacy_required", "privacy");
    if (field.privacy && PRIVACY_SOURCE[field.privacy] !== field.source) {
      issue("privacy_source_mismatch", "privacy");
    }
  });
export type FieldDef = z.infer<typeof fieldDefSchema>;

export const fieldsSchema = z
  .array(fieldDefSchema)
  .max(MAX_FIELDS)
  .superRefine((fields, ctx) => {
    const seenKeys = new Set<string>();
    const seenSources = new Set<FieldSource>();
    fields.forEach((field, index) => {
      if (seenKeys.has(field.key)) {
        ctx.addIssue({ code: "custom", message: "duplicate_key", path: [index, "key"] });
      }
      // Each profile, account or organisation value appears once; vCard and passes map it to one property.
      if (field.source !== "custom" && seenSources.has(field.source)) {
        ctx.addIssue({
          code: "custom",
          message: "duplicate_source",
          path: [index, "source"],
        });
      }
      seenKeys.add(field.key);
      seenSources.add(field.source);
    });
  });

function requireContrast(
  ctx: z.RefinementCtx,
  foreground: string,
  background: string,
  minimum: number,
  path: string[],
): void {
  if (contrastRatio(foreground, background) < minimum) {
    ctx.addIssue({ code: "custom", message: "low_contrast", path });
  }
}

export const brandSchema = z
  .object({
    primaryColor: colour,
    accentColor: colour,
    textColor: colour,
    backgroundColor: colour,
    logoMediaId: mediaId.optional(),
    backgroundMediaId: mediaId.optional(),
    font: z.enum(CARD_FONTS),
    corner: z.enum(CARD_CORNERS),
  })
  .superRefine((brand, ctx) =>
    requireContrast(ctx, brand.textColor, brand.backgroundColor, TEXT_MIN_CONTRAST, [
      "textColor",
    ]),
  );
export type CardBrand = z.infer<typeof brandSchema>;

export const walletSchema = z
  .object({
    apple: z.object({
      backgroundColor: colour,
      foregroundColor: colour,
      labelColor: colour,
      stripMediaId: mediaId.optional(),
    }),
    google: z.object({
      backgroundColor: colour,
      cardTitle: localisedText(40),
      heroMediaId: mediaId.optional(),
    }),
  })
  .superRefine(({ apple }, ctx) => {
    requireContrast(
      ctx,
      apple.foregroundColor,
      apple.backgroundColor,
      TEXT_MIN_CONTRAST,
      ["apple", "foregroundColor"],
    );
    requireContrast(ctx, apple.labelColor, apple.backgroundColor, LABEL_MIN_CONTRAST, [
      "apple",
      "labelColor",
    ]);
  });
export type CardWallet = z.infer<typeof walletSchema>;

export const qrSchema = z
  .object({
    foregroundColor: colour,
    backgroundColor: colour,
    withLogo: z.boolean(),
    errorCorrection: z.enum(QR_ERROR_CORRECTION),
    frameText: localisedText(30).optional(),
  })
  .superRefine((qr, ctx) => {
    requireContrast(ctx, qr.foregroundColor, qr.backgroundColor, QR_MIN_CONTRAST, [
      "foregroundColor",
    ]);
    if (qr.withLogo && qr.errorCorrection !== "H") {
      ctx.addIssue({
        code: "custom",
        message: "logo_needs_high_correction",
        path: ["errorCorrection"],
      });
    }
  });
export type CardQr = z.infer<typeof qrSchema>;

export type Overrides = Readonly<Record<string, string>>;

export type OverridesResult =
  | { ok: true; value: Overrides }
  | { ok: false; errors: Readonly<Record<string, string>> };

export interface MergeOverridesInput {
  /** Untrusted form input. */
  raw: unknown;
  /** The card's saved overrides (`BusinessCard.overrides`). */
  existing: unknown;
  fields: readonly FieldDef[];
  editor: Editor;
}

const stringRecord = z.record(z.string(), z.string());

function canEdit(edit: FieldEdit, editor: Editor): boolean {
  if (edit === "employee") return true;
  return edit === "admin" && editor === "admin";
}

/**
 * The card's new overrides: saved values for fields still on the template,
 * updated with the submitted keys this editor may change (trimmed, validated
 * by type, required fields kept non-empty). Keys the editor may not change are
 * dropped, not reported, so a stale form never blocks a save. Inputs are untouched.
 */
export function mergeOverrides({
  raw,
  existing,
  fields,
  editor,
}: MergeOverridesInput): OverridesResult {
  const submitted = stringRecord.safeParse(raw);
  if (!submitted.success) return { ok: false, errors: { _form: "invalid_overrides" } };
  const saved = stringRecord.safeParse(existing);
  const savedValues = saved.success ? saved.data : {};

  const custom = fields.filter((field) => field.source === "custom");
  // Saved values survive only while their field is editable and they still fit its type.
  const kept = custom
    .filter(
      (field) =>
        field.edit !== "locked" &&
        Object.hasOwn(savedValues, field.key) &&
        valueError(field.type, savedValues[field.key]) === null,
    )
    .map((field) => [field.key, savedValues[field.key]] as const);

  const updates = custom
    .filter(
      (field) => canEdit(field.edit, editor) && Object.hasOwn(submitted.data, field.key),
    )
    .map((field) => {
      const value = submitted.data[field.key].trim();
      const error =
        field.required && value === "" ? "required" : valueError(field.type, value);
      return { key: field.key, value, error };
    });

  const errors = updates.filter((update) => update.error !== null);
  if (errors.length > 0) {
    return {
      ok: false,
      errors: Object.fromEntries(
        errors.map((update) => [update.key, update.error as string]),
      ),
    };
  }
  return {
    ok: true,
    value: {
      ...Object.fromEntries(kept),
      ...Object.fromEntries(updates.map((update) => [update.key, update.value])),
    },
  };
}
