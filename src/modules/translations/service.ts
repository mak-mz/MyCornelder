import "server-only";
import { after } from "next/server";
import { getLocale } from "next-intl/server";
import { db } from "@/lib/db";
import { logger } from "@/lib/logger";
import {
  type FieldValues,
  TRANSLATABLE,
  TRANSLATABLE_TYPES,
  type TranslatableType,
  needsTranslation,
  overlayFields,
  pickSourceFields,
  sourceHash,
} from "./fields";
import { menuSourceFields } from "@/modules/meals/translation";
import { parseStoredMenu } from "@/modules/meals/menu";
import { isTranslationEnabled, translateToEnglish } from "./translator";

/** The only target language today; the table is ready for more. */
export const TARGET_LOCALE = "en";

interface SourceRecord {
  id: string;
  fields: FieldValues;
}

type Loader = (ids?: readonly string[]) => Promise<SourceRecord[]>;

const byIds = (ids?: readonly string[]) => (ids ? { id: { in: [...ids] } } : {});

function toSources(type: TranslatableType, rows: { id: string }[]): SourceRecord[] {
  return rows.map((row) => ({
    id: row.id,
    fields: pickSourceFields(type, row as Record<string, unknown>),
  }));
}

/** Reads the current Portuguese text of each content type. */
const LOADERS: Record<TranslatableType, Loader> = {
  article: async (ids) =>
    toSources(
      "article",
      await db.article.findMany({
        where: { ...byIds(ids), deletedAt: null },
        select: { id: true, title: true, summary: true, body: true },
      }),
    ),
  event: async (ids) =>
    toSources(
      "event",
      await db.event.findMany({
        where: { ...byIds(ids), deletedAt: null },
        select: { id: true, title: true, description: true, locationText: true },
      }),
    ),
  service: async (ids) =>
    toSources(
      "service",
      await db.serviceLink.findMany({
        where: byIds(ids),
        select: { id: true, title: true, description: true },
      }),
    ),
  serviceCategory: async (ids) =>
    toSources(
      "serviceCategory",
      await db.serviceCategory.findMany({
        where: byIds(ids),
        select: { id: true, name: true },
      }),
    ),
  newsCategory: async (ids) =>
    toSources(
      "newsCategory",
      await db.category.findMany({ where: byIds(ids), select: { id: true, name: true } }),
    ),
  feedbackCategory: async (ids) =>
    toSources(
      "feedbackCategory",
      await db.feedbackCategory.findMany({
        where: byIds(ids),
        select: { id: true, name: true },
      }),
    ),
  folder: async (ids) =>
    toSources(
      "folder",
      await db.folder.findMany({ where: byIds(ids), select: { id: true, name: true } }),
    ),
  document: async (ids) =>
    toSources(
      "document",
      await db.document.findMany({
        where: { ...byIds(ids), deletedAt: null },
        select: { id: true, title: true, description: true },
      }),
    ),
  department: async (ids) =>
    toSources(
      "department",
      await db.department.findMany({
        where: byIds(ids),
        select: { id: true, description: true },
      }),
    ),
  campaign: async (ids) =>
    toSources(
      "campaign",
      await db.campaign.findMany({
        where: byIds(ids),
        select: { id: true, title: true, body: true, ctaLabel: true },
      }),
    ),
  loginSlide: async (ids) =>
    toSources(
      "loginSlide",
      await db.loginSlide.findMany({
        where: byIds(ids),
        select: { id: true, title: true, subtitle: true },
      }),
    ),
  statement: async (ids) =>
    toSources(
      "statement",
      await db.companyStatement.findMany({
        where: byIds(ids),
        select: { id: true, title: true, body: true },
      }),
    ),
  recognition: async (ids) =>
    toSources(
      "recognition",
      await db.recognitionPost.findMany({
        where: { ...byIds(ids), deletedAt: null },
        select: { id: true, title: true, body: true },
      }),
    ),
  playChallenge: async (ids) =>
    toSources(
      "playChallenge",
      await db.playChallenge.findMany({
        where: byIds(ids),
        select: {
          id: true,
          title: true,
          description: true,
          instructions: true,
          requirements: true,
        },
      }),
    ),
  playCategory: async (ids) =>
    toSources(
      "playCategory",
      await db.playCategory.findMany({
        where: byIds(ids),
        select: { id: true, name: true, description: true },
      }),
    ),
  playBadge: async (ids) =>
    toSources(
      "playBadge",
      await db.playBadge.findMany({
        where: byIds(ids),
        select: { id: true, name: true, description: true },
      }),
    ),
  playLevel: async (ids) =>
    toSources(
      "playLevel",
      await db.playLevel.findMany({
        where: byIds(ids),
        select: { id: true, name: true, description: true },
      }),
    ),
  recognitionCategory: async (ids) =>
    toSources(
      "recognitionCategory",
      await db.recognitionCategory.findMany({
        where: byIds(ids),
        select: { id: true, name: true },
      }),
    ),
  congratulation: async (ids) =>
    toSources(
      "congratulation",
      await db.congratulation.findMany({
        where: byIds(ids),
        select: { id: true, message: true },
      }),
    ),
  onCallRoster: async (ids) =>
    toSources(
      "onCallRoster",
      await db.onCallRoster.findMany({
        where: byIds(ids),
        select: { id: true, notes: true },
      }),
    ),
  mealMenu: async (ids) =>
    (
      await db.mealMenu.findMany({
        where: byIds(ids),
        select: { id: true, notes: true, menu: true },
      })
    ).map((row) => ({
      id: row.id,
      fields: menuSourceFields(row.notes, parseStoredMenu(row.menu)),
    })),
  pulsePost: async (ids) =>
    toSources(
      "pulsePost",
      await db.pulsePost.findMany({
        where: { ...byIds(ids), deletedAt: null, hiddenAt: null },
        select: { id: true, body: true },
      }),
    ),
  pulseComment: async (ids) =>
    toSources(
      "pulseComment",
      await db.pulseComment.findMany({
        where: { ...byIds(ids), deletedAt: null, hiddenAt: null },
        select: { id: true, body: true },
      }),
    ),
  pulseGroup: async (ids) =>
    toSources(
      "pulseGroup",
      await db.pulseGroup.findMany({
        where: { ...byIds(ids), archivedAt: null },
        select: { id: true, name: true, description: true },
      }),
    ),
  pulseIdea: async (ids) =>
    toSources(
      "pulseIdea",
      await db.pulseIdea.findMany({
        where: byIds(ids),
        select: { id: true, title: true, description: true, response: true },
      }),
    ),
};

async function existingFor(type: TranslatableType, ids: readonly string[]) {
  const rows = await db.contentTranslation.findMany({
    where: { entityType: type, locale: TARGET_LOCALE, entityId: { in: [...ids] } },
    select: { entityId: true, sourceHash: true, isEdited: true },
  });
  return new Map(rows.map((row) => [row.entityId, row]));
}

/** Translates the records that have no English yet or whose Portuguese changed. */
async function translateRecords(
  type: TranslatableType,
  records: readonly SourceRecord[],
): Promise<number> {
  const existing = await existingFor(
    type,
    records.map((record) => record.id),
  );
  let translated = 0;
  for (const record of records) {
    if (Object.keys(record.fields).length === 0) continue;
    const hash = sourceHash(record.fields);
    if (!needsTranslation(existing.get(record.id) ?? null, hash)) continue;
    const english = await translateToEnglish(record.fields);
    if (!english) continue;
    await db.contentTranslation.upsert({
      where: {
        entityType_entityId_locale: {
          entityType: type,
          entityId: record.id,
          locale: TARGET_LOCALE,
        },
      },
      create: {
        entityType: type,
        entityId: record.id,
        locale: TARGET_LOCALE,
        fields: english,
        sourceHash: hash,
      },
      update: { fields: english, sourceHash: hash },
    });
    translated += 1;
  }
  return translated;
}

/**
 * Called after content is saved: translates it once the response has been
 * sent, so saving never waits for the translation.
 */
export function translateAfterSave(type: TranslatableType, id: string): void {
  if (!isTranslationEnabled()) return;
  after(async () => {
    try {
      await translateRecords(type, await LOADERS[type]([id]));
    } catch (error: unknown) {
      logger.error("translation.after_save_failed", error, { type, id });
    }
  });
}

export interface BacklogResult {
  translated: number;
  remaining: number;
}

/**
 * Translates existing content that has no up-to-date English, up to `limit`
 * records per call (so a request stays within the hosting time limit).
 */
export async function translateBacklog(limit: number): Promise<BacklogResult> {
  let translated = 0;
  let remaining = 0;
  for (const type of TRANSLATABLE_TYPES) {
    const records = await LOADERS[type]();
    const existing = await existingFor(
      type,
      records.map((record) => record.id),
    );
    const pending = records.filter(
      (record) =>
        Object.keys(record.fields).length > 0 &&
        needsTranslation(existing.get(record.id) ?? null, sourceHash(record.fields)),
    );
    const budget = Math.max(0, limit - translated);
    translated += await translateRecords(type, pending.slice(0, budget));
    remaining += Math.max(0, pending.length - budget);
  }
  return { translated, remaining };
}

/** English fields for the given records, keyed by record id. */
export async function englishFieldsFor(
  type: TranslatableType,
  ids: readonly string[],
): Promise<Map<string, FieldValues>> {
  const unique = [...new Set(ids.filter(Boolean))];
  if (unique.length === 0) return new Map();
  const rows = await db.contentTranslation.findMany({
    where: { entityType: type, locale: TARGET_LOCALE, entityId: { in: unique } },
    select: { entityId: true, fields: true },
  });
  return new Map(rows.map((row) => [row.entityId, row.fields as FieldValues]));
}

/**
 * Shows records in the reader's language: in English, translatable fields are
 * replaced where an English version exists; in Portuguese nothing changes.
 * `nested` localises related records too (e.g. an article's category).
 */
export async function localize<T extends { id: string }>(
  type: TranslatableType,
  rows: readonly T[],
  nested: readonly NestedSpec<T>[] = [],
): Promise<T[]> {
  if (rows.length === 0 || (await getLocale()) !== TARGET_LOCALE) return [...rows];
  const own = await englishFieldsFor(
    type,
    rows.map((row) => row.id),
  );
  const nestedMaps = await Promise.all(
    nested.map((spec) =>
      englishFieldsFor(
        spec.type,
        rows.map((row) => spec.get(row)?.id ?? ""),
      ),
    ),
  );
  return rows.map((row) => {
    let result = overlayFields(type, row, own.get(row.id));
    nested.forEach((spec, index) => {
      const related = spec.get(result);
      if (!related) return;
      const translated = overlayFields(
        spec.type,
        related,
        nestedMaps[index]?.get(related.id),
      );
      result = spec.set(result, translated);
    });
    return result;
  });
}

/**
 * Like `localize`, but rows for which `keepOriginal` is true stay as written
 * (e.g. a person's own posts, which they read and edit in their own words).
 */
export async function localizeExcept<T extends { id: string }>(
  type: TranslatableType,
  rows: readonly T[],
  keepOriginal: (row: T) => boolean,
  nested: readonly NestedSpec<T>[] = [],
): Promise<T[]> {
  const localized = await localize(type, rows, nested);
  return localized.map((row, index) => {
    const original = rows[index];
    return original && keepOriginal(original) ? original : row;
  });
}

export interface NestedSpec<T> {
  type: TranslatableType;
  get: (row: T) => { id: string } | null | undefined;
  set: (row: T, related: { id: string }) => T;
}

/** Convenience for a single record. */
export async function localizeOne<T extends { id: string }>(
  type: TranslatableType,
  row: T | null,
  nested: readonly NestedSpec<T>[] = [],
): Promise<T | null> {
  if (!row) return null;
  const [result] = await localize(type, [row], nested);
  return result ?? row;
}

/** A nested relation stored on `key` (e.g. article.category). */
export function nestedRelation<T, K extends keyof T>(
  type: TranslatableType,
  key: K,
): NestedSpec<T & { id: string }> {
  return {
    type,
    get: (row) => row[key] as { id: string } | null | undefined,
    set: (row, related) => ({ ...row, [key]: related }),
  };
}

export interface EditableTranslation {
  source: FieldValues;
  english: FieldValues;
  isEdited: boolean;
  /** The Portuguese changed after a person edited the English. */
  isOutdated: boolean;
}

export async function getEditableTranslation(
  type: TranslatableType,
  id: string,
): Promise<EditableTranslation | null> {
  const [record] = await LOADERS[type]([id]);
  if (!record) return null;
  const row = await db.contentTranslation.findUnique({
    where: {
      entityType_entityId_locale: {
        entityType: type,
        entityId: id,
        locale: TARGET_LOCALE,
      },
    },
  });
  return {
    source: record.fields,
    english: (row?.fields as FieldValues | undefined) ?? {},
    isEdited: row?.isEdited ?? false,
    isOutdated: Boolean(row?.isEdited && row.sourceHash !== sourceHash(record.fields)),
  };
}

/**
 * Saves a person's English. Leaving every field empty hands the record back to
 * automatic translation.
 */
export async function saveEditedTranslation(
  type: TranslatableType,
  id: string,
  english: FieldValues,
): Promise<void> {
  const [record] = await LOADERS[type]([id]);
  if (!record) return;
  const fields = Object.fromEntries(
    TRANSLATABLE[type]
      .map((field) => [field, (english[field] ?? "").trim()] as const)
      .filter(([, value]) => value !== ""),
  );
  const key = { entityType: type, entityId: id, locale: TARGET_LOCALE };
  if (Object.keys(fields).length === 0) {
    await db.contentTranslation.deleteMany({ where: key });
    translateAfterSave(type, id);
    return;
  }
  await db.contentTranslation.upsert({
    where: { entityType_entityId_locale: key },
    create: { ...key, fields, sourceHash: sourceHash(record.fields), isEdited: true },
    update: { fields, sourceHash: sourceHash(record.fields), isEdited: true },
  });
}

export interface TranslationStatus {
  enabled: boolean;
  total: number;
  translated: number;
  edited: number;
}

export async function translationStatus(): Promise<TranslationStatus> {
  let total = 0;
  for (const type of TRANSLATABLE_TYPES) {
    const records = await LOADERS[type]();
    total += records.filter((record) => Object.keys(record.fields).length > 0).length;
  }
  const [translated, edited] = await Promise.all([
    db.contentTranslation.count({ where: { locale: TARGET_LOCALE } }),
    db.contentTranslation.count({ where: { locale: TARGET_LOCALE, isEdited: true } }),
  ]);
  return { enabled: isTranslationEnabled(), total, translated, edited };
}

/**
 * Translates only a related record, for rows that are not themselves
 * translated (e.g. a feedback item's category name).
 */
export async function localizeRelation<T extends object, K extends keyof T>(
  type: TranslatableType,
  rows: readonly T[],
  key: K,
): Promise<T[]> {
  if (rows.length === 0 || (await getLocale()) !== TARGET_LOCALE) return [...rows];
  const related = rows.map((row) => row[key] as { id: string } | null | undefined);
  const english = await englishFieldsFor(
    type,
    related.map((item) => item?.id ?? ""),
  );
  return rows.map((row, index) => {
    const item = related[index];
    if (!item) return row;
    return { ...row, [key]: overlayFields(type, item, english.get(item.id)) };
  });
}

const ENGLISH_MATCH_LIMIT = 50;

/**
 * Ids of records whose English text contains the query, so a search typed in
 * English also finds content written in Portuguese.
 */
export async function englishTextMatches(
  types: readonly TranslatableType[],
  query: string,
): Promise<Map<TranslatableType, string[]>> {
  const result = new Map<TranslatableType, string[]>(types.map((type) => [type, []]));
  const needle = query.trim();
  if (!needle || types.length === 0) return result;
  const pattern = `%${needle.replace(/[\\%_]/g, (character) => `\\${character}`)}%`;
  const rows = await db.$queryRaw<{ entityType: string; entityId: string }[]>`
    SELECT "entityType", "entityId"
    FROM "ContentTranslation"
    WHERE "locale" = ${TARGET_LOCALE}
      AND "entityType" = ANY(${[...types]})
      AND "fields"::text ILIKE ${pattern}
    LIMIT ${ENGLISH_MATCH_LIMIT}`;
  for (const row of rows) {
    result.get(row.entityType as TranslatableType)?.push(row.entityId);
  }
  return result;
}
