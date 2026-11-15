import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import { logger } from "@/lib/logger";
import type { FieldValues } from "./fields";

const MODEL = "claude-opus-5-5";
const MAX_TOKENS = 16_000;
/** On a refusal, Anthropic re-runs the request on a suitable fallback model. */
const FALLBACK_BETA = "server-side-fallback-2026-07-01";

export const TRANSLATION_SYSTEM_PROMPT = `You translate content for MyCornelder, the staff intranet of Cornelder de Moçambique, the port operator in Beira and Maputo.

The user message is a JSON object whose values are written in Portuguese (Mozambique). Reply with the same keys, each value translated into clear, natural British English suited to a corporate intranet.

Keep unchanged: Markdown formatting and line breaks, links and URLs, numbers, dates, times, amounts and units, and proper nouns (people's names, Cornelder, MyCornelder, place names such as Beira and Maputo, names of departments, systems and products). Translate only: do not add, remove, summarise or explain anything. If a value is already in English, return it as it is.`;

let client: Anthropic | undefined;

/** Translation runs only when an Anthropic API key is configured. */
export function isTranslationEnabled(): boolean {
  return Boolean(process.env.ANTHROPIC_API_KEY?.trim());
}

function getClient(): Anthropic {
  client ??= new Anthropic();
  return client;
}

/**
 * Translates every field of one record in a single request and returns the
 * English values, or null when translation is off, refused or fails (the
 * Portuguese is then shown until a person adds the English).
 */
export async function translateToEnglish(
  fields: FieldValues,
): Promise<FieldValues | null> {
  const keys = Object.keys(fields);
  if (!isTranslationEnabled() || keys.length === 0) return null;

  const schema = z.object(Object.fromEntries(keys.map((key) => [key, z.string()])));
  try {
    const response = await getClient().beta.messages.parse({
      model: MODEL,
      max_tokens: MAX_TOKENS,
      betas: [FALLBACK_BETA],
      fallbacks: "default",
      system: TRANSLATION_SYSTEM_PROMPT,
      output_config: { effort: "low", format: betaZodOutputFormat(schema) },
      messages: [{ role: "user", content: JSON.stringify(fields) }],
    });
    if (response.stop_reason === "refusal" || !response.parsed_output) {
      logger.warn("translation.no_output", { stopReason: response.stop_reason });
      return null;
    }
    return response.parsed_output as FieldValues;
  } catch (error: unknown) {
    if (error instanceof Anthropic.RateLimitError) {
      logger.warn("translation.rate_limited", { message: error.message });
    } else if (error instanceof Anthropic.AuthenticationError) {
      logger.error("translation.bad_api_key", error);
    } else if (error instanceof Anthropic.APIError) {
      logger.error("translation.api_error", error, { status: error.status });
    } else {
      logger.error("translation.failed", error);
    }
    return null;
  }
}
