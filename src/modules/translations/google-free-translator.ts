import "server-only";
import { logger } from "@/lib/logger";
import type { FieldValues } from "./fields";
import { splitProtected } from "./markup";

/**
 * The free Google Translate endpoint used by the Google Translate web page.
 * It needs no account or key, but it is not an official service: Google may
 * limit or block it without notice. Every failure leaves the Portuguese.
 */
const ENDPOINT =
  "https://translate.googleapis.com/translate_a/single?client=gtx&sl=pt&tl=en&dt=t";
/** Keep each request small; several short parts share one request. */
const MAX_REQUEST_CHARACTERS = 4_000;
const REQUEST_TIMEOUT_MS = 15_000;
/** A short pause between requests, to stay well clear of rate limits. */
const PAUSE_BETWEEN_REQUESTS_MS = 150;
const LINE = "\n";

class FreeTranslateError extends Error {
  constructor(readonly status: number) {
    super(`Google Translate (free) answered ${status}`);
  }
}

/** Off when TRANSLATION_ENGINE=off, and always in unit tests. */
export function isFreeGoogleEnabled(): boolean {
  if (process.env.NODE_ENV === "test") return false;
  return process.env.TRANSLATION_ENGINE?.trim().toLowerCase() !== "off";
}

/** The translated text from the endpoint's answer: `[[["text", "source", …], …], …]`. */
export function readTranslation(body: unknown): string {
  if (!Array.isArray(body) || !Array.isArray(body[0])) {
    throw new Error("Unexpected answer from Google Translate (free)");
  }
  return body[0]
    .map((chunk: unknown) =>
      Array.isArray(chunk) && typeof chunk[0] === "string" ? chunk[0] : "",
    )
    .join("");
}

async function requestTranslation(text: string): Promise<string> {
  const response = await fetch(ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8" },
    body: new URLSearchParams({ q: text }).toString(),
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
  if (!response.ok) throw new FreeTranslateError(response.status);
  return readTranslation(await response.json());
}

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Groups single-line texts so that each request stays small. */
function toBatches(texts: readonly string[]): string[][] {
  const batches: string[][] = [];
  let current: string[] = [];
  let size = 0;
  for (const text of texts) {
    if (current.length > 0 && size + text.length + 1 > MAX_REQUEST_CHARACTERS) {
      batches.push(current);
      current = [];
      size = 0;
    }
    current.push(text);
    size += text.length + 1;
  }
  if (current.length > 0) batches.push(current);
  return batches;
}

/**
 * Translates single-line texts, several per request (one per line). If the
 * answer does not have one line per text, the batch is sent one text at a time.
 */
async function translateLines(texts: readonly string[]): Promise<string[]> {
  const results: string[] = [];
  let first = true;
  for (const batch of toBatches(texts)) {
    if (!first) await pause(PAUSE_BETWEEN_REQUESTS_MS);
    first = false;
    const lines = (await requestTranslation(batch.join(LINE))).split(LINE);
    if (lines.length === batch.length) {
      results.push(...lines);
      continue;
    }
    for (const text of batch) {
      await pause(PAUSE_BETWEEN_REQUESTS_MS);
      results.push((await requestTranslation(text)).replace(/\n/g, " "));
    }
  }
  return results;
}

interface Slot {
  field: string;
  /** Kept as written. */
  fixed: string | null;
  /** Spaces around the text, which the translator drops. */
  lead: string;
  trail: string;
}

/**
 * Translates every field of one record and returns the English values, or
 * null when the free service is off or fails.
 */
export async function translateWithFreeGoogle(
  fields: FieldValues,
): Promise<FieldValues | null> {
  if (!isFreeGoogleEnabled() || Object.keys(fields).length === 0) return null;

  const slots: Slot[] = [];
  const toTranslate: string[] = [];
  for (const [field, value] of Object.entries(fields)) {
    for (const part of splitProtected(value)) {
      if (!part.translate) {
        slots.push({ field, fixed: part.text, lead: "", trail: "" });
        continue;
      }
      const lead = part.text.match(/^\s*/)?.[0] ?? "";
      const trail = part.text.match(/\s*$/)?.[0] ?? "";
      slots.push({ field, fixed: null, lead, trail });
      toTranslate.push(part.text.trim());
    }
  }

  try {
    const translated = await translateLines(toTranslate);
    let next = 0;
    const english: FieldValues = Object.fromEntries(
      Object.keys(fields).map((field) => [field, ""]),
    );
    for (const slot of slots) {
      const text =
        slot.fixed ?? `${slot.lead}${(translated[next++] ?? "").trim()}${slot.trail}`;
      english[slot.field] += text;
    }
    return english;
  } catch (error: unknown) {
    if (error instanceof FreeTranslateError && error.status === 429) {
      logger.warn("translation.free_rate_limited", { message: error.message });
    } else {
      logger.error("translation.free_failed", error);
    }
    return null;
  }
}
