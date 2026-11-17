import "server-only";
import { z } from "zod";
import { logger } from "@/lib/logger";
import type { FieldValues } from "./fields";
import { fromTranslatedHtml, splitForTranslation, toTranslatableHtml } from "./markup";

/** Google Cloud Translation, Basic edition (v2). */
const ENDPOINT = "https://translation.googleapis.com/language/translate/v2";
const SOURCE_LANGUAGE = "pt";
const TARGET_LANGUAGE = "en";
/** Google advises at most ~5,000 characters per text piece. */
const MAX_PIECE_LENGTH = 4_500;
/** Per request: at most 128 pieces; keep the body well below the size limit. */
const MAX_PIECES_PER_REQUEST = 100;
const MAX_CHARACTERS_PER_REQUEST = 25_000;
const REQUEST_TIMEOUT_MS = 20_000;
const MAX_ERROR_DETAIL = 300;

const responseSchema = z.object({
  data: z.object({
    translations: z.array(z.object({ translatedText: z.string() })),
  }),
});

class GoogleTranslateError extends Error {
  constructor(
    readonly status: number,
    detail: string,
  ) {
    super(`Google Translate answered ${status}: ${detail}`);
  }
}

function apiKey(): string | undefined {
  return process.env.GOOGLE_TRANSLATE_API_KEY?.trim() || undefined;
}

/** True when a Google Cloud Translation API key is configured. */
export function isGoogleConfigured(): boolean {
  return apiKey() !== undefined;
}

interface Piece {
  field: string;
  /** Text to send, or null when the piece is only whitespace. */
  html: string | null;
  original: string;
}

function toPieces(fields: FieldValues): Piece[] {
  return Object.entries(fields).flatMap(([field, value]) =>
    splitForTranslation(value, MAX_PIECE_LENGTH).map((original) => ({
      field,
      original,
      html: original.trim() === "" ? null : toTranslatableHtml(original),
    })),
  );
}

/** Groups texts into requests that stay within Google's limits. */
function toBatches(texts: readonly string[]): string[][] {
  const batches: string[][] = [];
  let current: string[] = [];
  let size = 0;
  for (const text of texts) {
    const full =
      current.length >= MAX_PIECES_PER_REQUEST ||
      (current.length > 0 && size + text.length > MAX_CHARACTERS_PER_REQUEST);
    if (full) {
      batches.push(current);
      current = [];
      size = 0;
    }
    current.push(text);
    size += text.length;
  }
  if (current.length > 0) batches.push(current);
  return batches;
}

async function requestTranslations(key: string, texts: string[]): Promise<string[]> {
  const response = await fetch(ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Goog-Api-Key": key },
    body: JSON.stringify({
      q: texts,
      source: SOURCE_LANGUAGE,
      target: TARGET_LANGUAGE,
      format: "html",
    }),
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
  if (!response.ok) {
    const detail = (await response.text().catch(() => "")).slice(0, MAX_ERROR_DETAIL);
    throw new GoogleTranslateError(response.status, detail);
  }
  const translations = responseSchema.parse(await response.json()).data.translations;
  if (translations.length !== texts.length) {
    throw new Error(`Expected ${texts.length} translations, got ${translations.length}`);
  }
  return translations.map((translation) => translation.translatedText);
}

function logFailure(error: unknown): void {
  if (error instanceof GoogleTranslateError) {
    if (error.status === 429) {
      logger.warn("translation.google_rate_limited", { message: error.message });
    } else {
      logger.error("translation.google_api_error", error, { status: error.status });
    }
    return;
  }
  logger.error("translation.google_failed", error);
}

/**
 * Translates every field of one record and returns the English values, or
 * null when Google is not configured or the request fails (the Portuguese is
 * then shown until a person adds the English).
 */
export async function translateWithGoogle(
  fields: FieldValues,
): Promise<FieldValues | null> {
  const key = apiKey();
  if (!key || Object.keys(fields).length === 0) return null;

  const pieces = toPieces(fields);
  const toSend = pieces.flatMap((piece) => (piece.html === null ? [] : [piece.html]));
  try {
    const translated: string[] = [];
    for (const batch of toBatches(toSend)) {
      translated.push(...(await requestTranslations(key, batch)));
    }
    let next = 0;
    const english: FieldValues = {};
    for (const piece of pieces) {
      const text =
        piece.html === null
          ? piece.original
          : fromTranslatedHtml(translated[next++] ?? "");
      english[piece.field] = (english[piece.field] ?? "") + text;
    }
    return english;
  } catch (error: unknown) {
    logFailure(error);
    return null;
  }
}
