"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import {
  type ActionResult,
  failure,
  formDataToObject,
  success,
  zodFieldErrors,
} from "@/lib/actions";
import { requirePermission } from "@/lib/auth/principal";
import { logger } from "@/lib/logger";
import { ForbiddenError } from "@/modules/authorization/policy";
import { PlayError } from "./kinds";
import { answersFromForm } from "./quiz";
import { participationSchema } from "./schemas";
import {
  type QuizOutcome,
  setLeaderboardVisibility,
  submitParticipation,
  submitQuizAnswers,
} from "./service";

/** Employee actions. Amounts of XP are never read from the browser. */

async function errorMessage(error: unknown, context: string): Promise<string> {
  const t = await getTranslations("play.errors");
  if (error instanceof PlayError) return t(error.code);
  if (error instanceof ForbiddenError) return t("forbidden");
  logger.error(context, error);
  return t("generic");
}

export async function submitParticipationAction(
  _previous: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  const user = await requirePermission("play:participate");
  const t = await getTranslations("play.errors");
  const parsed = participationSchema.safeParse(formDataToObject(formData));
  if (!parsed.success) return failure(t("invalid"), zodFieldErrors(parsed.error));
  try {
    await submitParticipation(user.principal, parsed.data);
  } catch (error: unknown) {
    return failure(await errorMessage(error, "play.participation_failed"));
  }
  revalidatePath("/play", "layout");
  return success(undefined);
}

export async function submitQuizAction(
  _previous: ActionResult<QuizOutcome>,
  formData: FormData,
): Promise<ActionResult<QuizOutcome>> {
  const user = await requirePermission("play:participate");
  const challengeId = String(formData.get("challengeId") ?? "");
  if (!challengeId) {
    const t = await getTranslations("play.errors");
    return failure(t("invalid"));
  }
  try {
    const outcome = await submitQuizAnswers(
      user.principal,
      challengeId,
      answersFromForm(formData.entries()),
    );
    revalidatePath("/play", "layout");
    return success(outcome);
  } catch (error: unknown) {
    return failure(await errorMessage(error, "play.quiz_failed"));
  }
}

export async function setLeaderboardVisibilityAction(formData: FormData): Promise<void> {
  const user = await requirePermission("play:view");
  const visible = formData.get("visible") === "true";
  try {
    await setLeaderboardVisibility(user.principal, visible);
  } catch (error: unknown) {
    logger.error("play.privacy_failed", error);
    redirect("/play/progress?error=generic");
  }
  revalidatePath("/play", "layout");
  redirect("/play/progress?notice=privacy");
}
