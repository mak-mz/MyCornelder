import "server-only";
import { isClaudeConfigured, translateWithClaude } from "./claude-translator";
import type { FieldValues } from "./fields";
import { isGoogleConfigured, translateWithGoogle } from "./google-translator";

export type TranslationEngine = "google" | "claude";

/**
 * Google Translate when `GOOGLE_TRANSLATE_API_KEY` is set; otherwise Claude
 * when `ANTHROPIC_API_KEY` is set; otherwise translation is off.
 */
export function activeTranslationEngine(): TranslationEngine | null {
  if (isGoogleConfigured()) return "google";
  if (isClaudeConfigured()) return "claude";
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
    default:
      return null;
  }
}
