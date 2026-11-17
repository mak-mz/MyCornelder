import "server-only";
import { isClaudeConfigured, translateWithClaude } from "./claude-translator";
import type { FieldValues } from "./fields";
import { isFreeGoogleEnabled, translateWithFreeGoogle } from "./google-free-translator";
import { isGoogleConfigured, translateWithGoogle } from "./google-translator";

export type TranslationEngine = "google" | "claude" | "google-free";

/**
 * Google Cloud Translation when `GOOGLE_TRANSLATE_API_KEY` is set; otherwise
 * Claude when `ANTHROPIC_API_KEY` is set; otherwise the free Google Translate
 * service, unless `TRANSLATION_ENGINE=off`.
 */
export function activeTranslationEngine(): TranslationEngine | null {
  if (isGoogleConfigured()) return "google";
  if (isClaudeConfigured()) return "claude";
  if (isFreeGoogleEnabled()) return "google-free";
  return null;
}

export function isTranslationEnabled(): boolean {
  return activeTranslationEngine() !== null;
}

/**
 * The English version of one record's Portuguese fields, or null when
 * translation is off or fails.
 */
export async function translateToEnglish(
  fields: FieldValues,
): Promise<FieldValues | null> {
  switch (activeTranslationEngine()) {
    case "google":
      return translateWithGoogle(fields);
    case "claude":
      return translateWithClaude(fields);
    case "google-free":
      return translateWithFreeGoogle(fields);
    default:
      return null;
  }
}
