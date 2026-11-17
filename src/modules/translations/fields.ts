import { createHash } from "node:crypto";

/**
 * Database content that is shown in English when the interface is in English.
 * Names of departments and places are proper nouns and stay as written.
 */
export const TRANSLATABLE = {
  article: ["title", "summary", "body"],
  event: ["title", "description", "locationText"],
  service: ["title", "description"],
  serviceCategory: ["name"],
  newsCategory: ["name"],
  feedbackCategory: ["name"],
  folder: ["name"],
  document: ["title", "description"],
  department: ["description"],
  campaign: ["title", "body", "ctaLabel"],
  loginSlide: ["title", "subtitle"],
  recognition: ["title", "body"],
  statement: ["title", "body"],
  playChallenge: ["title", "description", "instructions", "requirements"],
  playCategory: ["name", "description"],
  playBadge: ["name", "description"],
  playLevel: ["name", "description"],
  recognitionCategory: ["name"],
  congratulation: ["message"],
  onCallRoster: ["notes"],
  /** Plus one field per dish, keyed by `menuDishKey` (see meals/translation.ts). */
  mealMenu: ["notes", "menuNote"],
  pulsePost: ["body"],
  pulseComment: ["body"],
  pulseGroup: ["name", "description"],
  pulseIdea: ["title", "description", "response"],
} as const satisfies Record<string, readonly string[]>;

export type TranslatableType = keyof typeof TRANSLATABLE;
export type FieldValues = Record<string, string>;

export const TRANSLATABLE_TYPES = Object.keys(TRANSLATABLE) as TranslatableType[];

export function isTranslatableType(value: unknown): value is TranslatableType {
  return typeof value === "string" && value in TRANSLATABLE;
}

/** The record's non-empty Portuguese text, limited to its translatable fields. */
export function pickSourceFields(
  type: TranslatableType,
  row: Record<string, unknown>,
): FieldValues {
  const fields: FieldValues = {};
  for (const field of TRANSLATABLE[type]) {
    const value = row[field];
    if (typeof value === "string" && value.trim() !== "") fields[field] = value;
  }
  return fields;
}

/** Stable fingerprint of the source text, to know when a translation is out of date. */
export function sourceHash(fields: FieldValues): string {
  const ordered = Object.keys(fields)
    .sort()
    .map((key) => [key, fields[key]]);
  return createHash("sha256").update(JSON.stringify(ordered)).digest("hex").slice(0, 32);
}

/**
 * A person's edit always wins; otherwise translate when there is no English
 * yet or the Portuguese changed since the last translation.
 */
export function needsTranslation(
  existing: { sourceHash: string; isEdited: boolean } | null,
  hash: string,
): boolean {
  if (!existing) return true;
  if (existing.isEdited) return false;
  return existing.sourceHash !== hash;
}

/** A copy of the record with its English fields applied where they exist. */
export function overlayFields<T extends object>(
  type: TranslatableType,
  row: T,
  translated: FieldValues | undefined,
): T {
  if (!translated) return row;
  const replacements = Object.fromEntries(
    TRANSLATABLE[type]
      .map((field) => [field, translated[field]] as const)
      .filter(([, value]) => typeof value === "string" && value.trim() !== ""),
  );
  return { ...row, ...replacements };
}
