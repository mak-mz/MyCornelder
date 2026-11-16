import "server-only";
import { getTranslations } from "next-intl/server";
import { type ActionResult, failure } from "@/lib/actions";
import { logger } from "@/lib/logger";
import { ForbiddenError } from "@/modules/authorization/policy";
import { PulseError } from "./constants";

/**
 * Turns service errors into translated messages for the Pulse server actions.
 * Kept out of the "use server" files: every export there becomes a callable
 * endpoint, and these helpers must not be.
 */

export async function pulseErrorMessage(
  error: unknown,
  context: string,
): Promise<string> {
  const t = await getTranslations("pulse.errors");
  if (error instanceof PulseError) return t(error.code);
  if (error instanceof ForbiddenError) return t("forbidden");
  logger.error(context, error);
  return t("generic");
}

export async function invalidInput(
  fieldErrors?: Record<string, string[]>,
): Promise<ActionResult<never>> {
  const t = await getTranslations("pulse.errors");
  return failure(t("invalid"), fieldErrors);
}
