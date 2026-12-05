import { z } from "zod";
import type { Locale } from "@/i18n/request";
import { DEFAULT_CARD_TEMPLATE } from "./defaults";
import {
  type FieldDef,
  type FieldSource,
  FIELD_SOURCES,
  brandSchema,
  fieldsSchema,
  privacyFor,
  qrSchema,
  safeText,
  sourceType,
  walletSchema,
} from "./schemas";
import type { CardRecord } from "./view";

/**
 * Rules for the template designer. Pure and browser-safe: the designer checks
 * a draft live with these, and the server action checks it again on save.
 */

const MAX_DRAFT_BYTES = 64 * 1024;
const recordId = z.string().regex(/^[a-z0-9]{1,64}$/i);

export const templateDraftSchema = z.object({
  name: safeText(80),
  isDefault: z.boolean(),
  departmentId: recordId.nullable(),
  locationId: recordId.nullable(),
  brand: brandSchema,
  fields: fieldsSchema,
  wallet: walletSchema,
  qr: qrSchema,
});
export type TemplateDraft = z.infer<typeof templateDraftSchema>;

export type DraftResult =
  | { ok: true; value: TemplateDraft }
  | { ok: false; errors: Readonly<Record<string, string>> };

/** Schema codes (`low_contrast`) are kept; Zod's own English messages become `invalid`. */
function errorCode(message: string): string {
  return /^[a-z_]+$/.test(message) ? message : "invalid";
}

/** Checks a draft; errors are keyed by path (`brand.textColor`, `fields.2.key`). */
export function validateDraft(draft: unknown): DraftResult {
  const parsed = templateDraftSchema.safeParse(draft);
  if (parsed.success) return { ok: true, value: parsed.data };
  const errors = parsed.error.issues.reduce<Record<string, string>>((all, issue) => {
    const path = issue.path.join(".") || "_form";
    return path in all ? all : { ...all, [path]: errorCode(issue.message) };
  }, {});
  return { ok: false, errors };
}

/** The draft the designer posts as JSON. */
export function parseTemplateDraft(json: string): DraftResult {
  if (new TextEncoder().encode(json).length > MAX_DRAFT_BYTES) {
    return { ok: false, errors: { _form: "too_large" } };
  }
  try {
    return validateDraft(JSON.parse(json));
  } catch {
    return { ok: false, errors: { _form: "invalid_json" } };
  }
}

export interface StoredTemplate {
  name: string;
  isDefault: boolean;
  departmentId: string | null;
  locationId: string | null;
  brand: unknown;
  fields: unknown;
  wallet: unknown;
  qr: unknown;
}

const PARTS = {
  brand: brandSchema,
  fields: fieldsSchema,
  wallet: walletSchema,
  qr: qrSchema,
};
type Part = keyof typeof PARTS;

/**
 * The designer's starting draft. A stored part that no longer passes its
 * schema (an older version, a hand edit) starts from the Cornelder design
 * instead, and `repaired` names it so the page can say so.
 */
export function draftFromRecord(record: StoredTemplate): {
  draft: TemplateDraft;
  repaired: Part[];
} {
  const parsed = {
    brand: brandSchema.safeParse(record.brand),
    fields: fieldsSchema.safeParse(record.fields),
    wallet: walletSchema.safeParse(record.wallet),
    qr: qrSchema.safeParse(record.qr),
  };
  const repaired = (Object.keys(PARTS) as Part[]).filter((part) => !parsed[part].success);
  return {
    draft: {
      name: record.name,
      isDefault: record.isDefault,
      departmentId: record.departmentId,
      locationId: record.locationId,
      brand: parsed.brand.data ?? DEFAULT_CARD_TEMPLATE.brand,
      fields: parsed.fields.data ?? [...DEFAULT_CARD_TEMPLATE.fields],
      wallet: parsed.wallet.data ?? DEFAULT_CARD_TEMPLATE.wallet,
      qr: parsed.qr.data ?? DEFAULT_CARD_TEMPLATE.qr,
    },
    repaired,
  };
}

export function moveField(
  fields: readonly FieldDef[],
  index: number,
  delta: -1 | 1,
): FieldDef[] {
  const target = index + delta;
  if (index < 0 || target < 0 || target >= fields.length) return [...fields];
  return fields.map((field, position) => {
    if (position === index) return fields[target];
    if (position === target) return fields[index];
    return field;
  });
}

export function removeField(fields: readonly FieldDef[], index: number): FieldDef[] {
  return fields.filter((_, position) => position !== index);
}

export function updateField(
  fields: readonly FieldDef[],
  index: number,
  patch: Partial<FieldDef>,
): FieldDef[] {
  return fields.map((field, position) =>
    position === index ? ({ ...field, ...patch } as FieldDef) : field,
  );
}

/** Sources that can still be added: each profile value once, custom always. */
export function availableSources(fields: readonly FieldDef[]): FieldSource[] {
  const used = new Set(fields.map((field) => field.source));
  return FIELD_SOURCES.filter((source) => source === "custom" || !used.has(source));
}

const SOURCE_LABELS: Readonly<Record<FieldSource, { pt: string; en: string }>> = {
  "profile.displayName": { pt: "Nome", en: "Name" },
  "profile.firstName": { pt: "Nome próprio", en: "First name" },
  "profile.lastName": { pt: "Apelido", en: "Last name" },
  "profile.jobTitle": { pt: "Cargo", en: "Job title" },
  "profile.mobilePhone": { pt: "Telemóvel", en: "Mobile" },
  "profile.phoneExt": { pt: "Extensão", en: "Extension" },
  "user.email": { pt: "E-mail", en: "Email" },
  "department.name": { pt: "Departamento", en: "Department" },
  "location.name": { pt: "Local", en: "Location" },
  custom: { pt: "Novo campo", en: "New field" },
};

/** Shown everywhere except the front of the Apple pass, which has little room. */
const NEW_FIELD_SHOW = {
  web: true,
  vcard: true,
  appleFront: false,
  appleBack: true,
  google: true,
};

function uniqueKey(base: string, fields: readonly FieldDef[]): string {
  const taken = new Set(fields.map((field) => field.key));
  if (!taken.has(base)) return base;
  let counter = 2;
  while (taken.has(`${base}${counter}`)) counter += 1;
  return `${base}${counter}`;
}

/** `profile.mobilePhone` gives `mobilePhone`; `department.name` gives `department`. */
function sourceKey(source: Exclude<FieldSource, "custom">): string {
  const [owner, property] = source.split(".");
  return property === "name" ? owner : property;
}

/**
 * Appends a field for the source. Profile, account and organisation values
 * are locked (they are changed where they live) and carry their privacy tie;
 * a custom field starts as text the employee may fill in.
 */
export function addField(fields: readonly FieldDef[], source: FieldSource): FieldDef[] {
  const label = SOURCE_LABELS[source];
  if (source === "custom") {
    const field: FieldDef = {
      key: uniqueKey("custom", fields),
      source,
      type: "text",
      label,
      edit: "employee",
      required: false,
      show: NEW_FIELD_SHOW,
    };
    return [...fields, field];
  }
  const privacy = privacyFor(source);
  const field: FieldDef = {
    key: uniqueKey(sourceKey(source), fields),
    source,
    type: sourceType(source),
    label,
    edit: "locked",
    required: false,
    ...(privacy ? { privacy } : {}),
    show: NEW_FIELD_SHOW,
  };
  return [...fields, field];
}

export interface AssignedTemplate {
  id: string;
  name?: string;
  departmentId: string | null;
  locationId: string | null;
}

/**
 * Another live template for exactly the same department and location would
 * make the automatic choice ambiguous: its name, or null when there is none.
 */
export function assignmentConflict(
  template: AssignedTemplate,
  others: readonly AssignedTemplate[],
): string | null {
  if (!template.departmentId && !template.locationId) return null;
  const clash = others.find(
    (other) =>
      other.id !== template.id &&
      other.departmentId === template.departmentId &&
      other.locationId === template.locationId,
  );
  return clash ? (clash.name ?? clash.id) : null;
}

/**
 * There is always one default template: it changes by making another one the
 * default, never by switching it off. Archived templates cannot be the default.
 */
export function defaultChangeError(
  current: { isDefault: boolean; archived: boolean },
  wantsDefault: boolean,
): "keep_default" | "archived_default" | null {
  if (current.isDefault && !wantsDefault) return "keep_default";
  if (wantsDefault && current.archived) return "archived_default";
  return null;
}

const SAMPLE_DATE = new Date("2026-01-01T00:00:00Z");

/** A sample person on the draft, for the designer's preview. */
export function sampleRecord(draft: TemplateDraft, displayName: string): CardRecord {
  const [firstName = displayName, ...rest] = displayName.split(" ");
  return {
    id: "sample",
    slug: "exemplo",
    status: "ACTIVE",
    publishConsentAt: SAMPLE_DATE,
    userId: "sample",
    updatedAt: SAMPLE_DATE,
    overrides: {},
    template: {
      brand: draft.brand,
      fields: draft.fields,
      qr: draft.qr,
      wallet: draft.wallet,
    },
    user: {
      email: "nome.apelido@cornelder.co.mz",
      status: "ACTIVE",
      deletedAt: null,
      profile: {
        displayName,
        firstName,
        lastName: rest.join(" "),
        jobTitle: "Técnica Superior",
        mobilePhone: "+258 84 000 0000",
        phoneExt: "123",
        showMobilePhone: true,
        photoKey: null,
        department: { name: "Direcção de Operações" },
        location: { name: "Beira" },
      },
    },
  };
}

/** The text printed under a QR code, or null when the stored settings have none or are invalid. */
export function qrFrameText(storedQr: unknown, locale: Locale): string | null {
  const parsed = qrSchema.safeParse(storedQr);
  return parsed.success ? (parsed.data.frameText?.[locale] ?? null) : null;
}
