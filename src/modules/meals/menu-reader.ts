import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import { logger } from "@/lib/logger";
import { type WeeklyMenu, cleanMenu } from "./menu";

const MODEL = "claude-opus-5-5";
const MAX_TOKENS = 8_000;
/** On a refusal, Anthropic re-runs the request on a suitable fallback model. */
const FALLBACK_BETA = "server-side-fallback-2026-07-01";

export const MENU_READER_PROMPT = `You read the weekly canteen menu of Cornelder de Moçambique, uploaded as a PDF or photo (often a scan).

Transcribe the menu table into the requested JSON, keeping the Portuguese text exactly as written (fix only obvious scanning errors such as "Arrox" for "Arroz"). For each day row:
- date: the row's date as YYYY-MM-DD. If a row has only a weekday, work it out from the week in the title.
- main1 / main2: "Prato principal (Opção 1)" and "(Opção 2)".
- side1 / side2: "Acompanhamento (Opção 1)" and "(Opção 2)".
- diet: "Dieta".
Each cell becomes a list with one item per line or dish. Leave a list empty when the cell is empty.
note: any remark printed below or around the table (portion sizes, when soups are served), or null.

Ignore logos, restaurant names, letterheads, stamps and decoration. Do not invent dishes: if the file holds no menu table, return no days.`;

/** Plain schema for the structured output (no regex or transforms). */
const extractedMenuSchema = z.object({
  days: z.array(
    z.object({
      date: z.string(),
      main1: z.array(z.string()),
      main2: z.array(z.string()),
      side1: z.array(z.string()),
      side2: z.array(z.string()),
      diet: z.array(z.string()),
    }),
  ),
  note: z.string().nullable(),
});

let client: Anthropic | undefined;

/** Menus are read automatically only when an Anthropic API key is configured. */
export function isMenuReadingEnabled(): boolean {
  return Boolean(process.env.ANTHROPIC_API_KEY?.trim());
}

function getClient(): Anthropic {
  client ??= new Anthropic();
  return client;
}

type FileBlock =
  | {
      type: "document";
      source: { type: "base64"; media_type: "application/pdf"; data: string };
    }
  | { type: "image"; source: { type: "base64"; media_type: "image/webp"; data: string } };

function fileBlock(kind: string, bytes: Uint8Array): FileBlock | null {
  const data = Buffer.from(bytes).toString("base64");
  if (kind === "pdf") {
    return {
      type: "document",
      source: { type: "base64", media_type: "application/pdf", data },
    };
  }
  // Uploaded images are stored as WebP (see media/process.ts).
  if (kind === "image") {
    return { type: "image", source: { type: "base64", media_type: "image/webp", data } };
  }
  return null;
}

function logFailure(error: unknown): void {
  if (error instanceof Anthropic.RateLimitError) {
    logger.warn("menu.read_rate_limited", { message: error.message });
  } else if (error instanceof Anthropic.AuthenticationError) {
    logger.error("menu.read_bad_api_key", error);
  } else if (error instanceof Anthropic.APIError) {
    logger.error("menu.read_api_error", error, { status: error.status });
  } else {
    logger.error("menu.read_failed", error);
  }
}

/**
 * The dishes in an uploaded menu, or null when reading is off, the file holds
 * no menu, or the request fails. Never throws: the file is still published and
 * the dishes can be typed in by hand.
 */
export async function readMenuFile(
  kind: string,
  bytes: Uint8Array,
): Promise<WeeklyMenu | null> {
  const block = fileBlock(kind, bytes);
  if (!isMenuReadingEnabled() || !block) return null;
  try {
    const response = await getClient().beta.messages.parse({
      model: MODEL,
      max_tokens: MAX_TOKENS,
      betas: [FALLBACK_BETA],
      fallbacks: "default",
      system: MENU_READER_PROMPT,
      output_config: {
        effort: "medium",
        format: betaZodOutputFormat(extractedMenuSchema),
      },
      messages: [
        {
          role: "user",
          content: [block, { type: "text", text: "Transcribe this week's menu." }],
        },
      ],
    });
    if (response.stop_reason === "refusal" || !response.parsed_output) {
      logger.warn("menu.read_no_output", { stopReason: response.stop_reason });
      return null;
    }
    const menu = cleanMenu(response.parsed_output);
    return menu.days.length > 0 ? menu : null;
  } catch (error: unknown) {
    logFailure(error);
    return null;
  }
}
