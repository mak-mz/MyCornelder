import type { Locale } from "@/i18n/request";
import {
  type FieldDef,
  type FieldSource,
  type FieldType,
  MAX_VALUE_LENGTH,
  type Overrides,
  UNSAFE_CHARS,
  valueError,
} from "./schemas";

/**
 * Builds a card from the employee's data, the template's fields and the card's
 * overrides (ADR-026). Pure: callers load the data; nothing here reads the
 * database, the session or the privacy flags (see `privacy.ts`).
 */

/** The employee data a card can draw on; loaded by the caller from Prisma. */
export interface CardSourceData {
  profile: {
    displayName: string;
    firstName: string;
    lastName: string;
    jobTitle: string | null;
    mobilePhone: string | null;
    phoneExt: string | null;
  };
  user: { email: string };
  department: { name: string } | null;
  location: { name: string } | null;
}

export interface ResolvedField {
  key: string;
  label: string;
  value: string;
  type: FieldType;
  source: FieldSource;
  privacy?: FieldDef["privacy"];
  show: FieldDef["show"];
}

export interface ResolvedCard {
  /** Fields with a value, in template order. */
  fields: readonly ResolvedField[];
  /** Keys of required fields that ended up empty; the card should not be published. */
  missingRequired: readonly string[];
  /** Keys whose value was dropped because it no longer fits the field's type. */
  invalid: readonly string[];
}

export interface ResolveCardInput {
  source: CardSourceData;
  fields: readonly FieldDef[];
  overrides: Overrides;
  locale: Locale;
}

const UNSAFE_CHARS_GLOBAL = new RegExp(UNSAFE_CHARS.source, "gu");

/**
 * Profile data comes from other forms, so every value is cleaned again before it
 * reaches a card: unsafe characters become spaces, whitespace collapses, and the
 * length is capped by code point so no character is cut in half.
 */
export function cleanText(value: string | null | undefined): string {
  if (!value) return "";
  const collapsed = value.replace(UNSAFE_CHARS_GLOBAL, " ").replace(/\s+/g, " ").trim();
  return [...collapsed].slice(0, MAX_VALUE_LENGTH).join("").trimEnd();
}

function sourceValue(
  data: CardSourceData,
  source: Exclude<FieldSource, "custom">,
): string | null {
  switch (source) {
    case "profile.displayName":
      return data.profile.displayName;
    case "profile.firstName":
      return data.profile.firstName;
    case "profile.lastName":
      return data.profile.lastName;
    case "profile.jobTitle":
      return data.profile.jobTitle;
    case "profile.mobilePhone":
      return data.profile.mobilePhone;
    case "profile.phoneExt":
      return data.profile.phoneExt;
    case "user.email":
      return data.user.email;
    case "department.name":
      return data.department?.name ?? null;
    case "location.name":
      return data.location?.name ?? null;
  }
}

function rawValue(
  field: FieldDef,
  data: CardSourceData,
  overrides: Overrides,
): string | null | undefined {
  if (field.source !== "custom") return sourceValue(data, field.source);
  // Only editable custom fields take overrides; an empty override clears the default.
  const usesOverride = field.edit !== "locked" && Object.hasOwn(overrides, field.key);
  return usesOverride ? overrides[field.key] : field.defaultValue;
}

export function resolveCard({
  source,
  fields,
  overrides,
  locale,
}: ResolveCardInput): ResolvedCard {
  // A value is re-checked against its field's type here, not only when saved:
  // a field retyped after the save (text to url) must not turn old text into a link.
  const valued = fields.map((field) => {
    const value = cleanText(rawValue(field, source, overrides));
    const invalid = value !== "" && valueError(field.type, value) !== null;
    return { field, value: invalid ? "" : value, invalid };
  });

  return {
    fields: valued
      .filter(({ value }) => value !== "")
      .map(({ field, value }) => ({
        key: field.key,
        label: field.label[locale],
        value,
        type: field.type,
        source: field.source,
        ...(field.privacy ? { privacy: field.privacy } : {}),
        show: field.show,
      })),
    missingRequired: valued
      .filter(({ field, value }) => field.required && value === "")
      .map(({ field }) => field.key),
    invalid: valued.filter(({ invalid }) => invalid).map(({ field }) => field.key),
  };
}
