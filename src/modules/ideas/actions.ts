"use server";

import { revalidatePath } from "next/cache";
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
import { IdeaError } from "./access";
import { ideaReviewSchema, ideaSchema } from "./schemas";
import { reviewIdea, submitIdea } from "./service";

async function ideaErrorMessage(error: unknown, context: string): Promise<string> {
  const t = await getTranslations("pulse.ideas.errors");
  if (error instanceof IdeaError) return t(error.code);
  logger.error(context, error);
  return t("generic");
}

export async function submitIdeaAction(
  _previous: ActionResult<{ id: string; reference: string }>,
  formData: FormData,
): Promise<ActionResult<{ id: string; reference: string }>> {
  const user = await requirePermission("ideas:submit");
  const parsed = ideaSchema.safeParse(formDataToObject(formData));
  if (!parsed.success) {
    const t = await getTranslations("pulse.ideas.errors");
    const fieldErrors = zodFieldErrors(parsed.error);
    return failure(
      fieldErrors.attachmentIds?.includes("anonymous_attachments")
        ? t("anonymousAttachments")
        : t("invalid"),
      fieldErrors,
    );
  }
  try {
    const idea = await submitIdea(user.principal, parsed.data);
    revalidatePath("/pulse/ideas");
    return success(idea);
  } catch (error: unknown) {
    return failure(await ideaErrorMessage(error, "ideas.submit_failed"));
  }
}

export async function reviewIdeaAction(
  _previous: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  const user = await requirePermission("ideas:review");
  const parsed = ideaReviewSchema.safeParse(formDataToObject(formData));
  if (!parsed.success) {
    const t = await getTranslations("pulse.ideas.errors");
    return failure(t("invalid"), zodFieldErrors(parsed.error));
  }
  try {
    await reviewIdea(user.principal, parsed.data);
    revalidatePath("/pulse/ideas");
    revalidatePath(`/pulse/ideas/${parsed.data.ideaId}`);
    return success(undefined);
  } catch (error: unknown) {
    return failure(await ideaErrorMessage(error, "ideas.review_failed"));
  }
}
