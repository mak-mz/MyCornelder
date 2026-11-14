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
import {
  feedbackCommentSchema,
  reviewStatusSchema,
  submitFeedbackSchema,
} from "./schemas";
import { addFeedbackComment, submitFeedback, updateFeedbackReview } from "./service";

function isRedirect(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "digest" in error &&
    String((error as { digest: unknown }).digest).startsWith("NEXT_REDIRECT")
  );
}

async function handleError(error: unknown, context: string): Promise<ActionResult> {
  const t = await getTranslations("feedback.errors");
  if (error instanceof ForbiddenError) return failure(t("forbidden"));
  logger.error(context, error);
  return failure(t("generic"));
}

export async function submitFeedbackAction(
  _previous: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  const user = await requirePermission("feedback:submit");
  const parsed = submitFeedbackSchema.safeParse(formDataToObject(formData));
  if (!parsed.success) {
    const t = await getTranslations("feedback.errors");
    return failure(t("invalid"), zodFieldErrors(parsed.error));
  }
  let target = "/feedback";
  try {
    const created = await submitFeedback(user.principal, parsed.data);
    revalidatePath("/feedback");
    revalidatePath("/feedback/review");
    // Anonymous submissions have no owner page; show the confirmation instead.
    target = parsed.data.isAnonymous
      ? `/feedback?submitted=${encodeURIComponent(created.reference)}`
      : `/feedback/${created.id}`;
  } catch (error: unknown) {
    if (isRedirect(error)) throw error;
    return handleError(error, "feedback.submit_failed");
  }
  redirect(target);
}

export async function reviewStatusAction(
  _previous: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  const user = await requirePermission("feedback:review");
  const parsed = reviewStatusSchema.safeParse(formDataToObject(formData));
  if (!parsed.success) {
    const t = await getTranslations("feedback.errors");
    return failure(t("invalid"), zodFieldErrors(parsed.error));
  }
  try {
    const { feedbackId, ...data } = parsed.data;
    await updateFeedbackReview(user.principal, feedbackId, data);
    revalidatePath("/feedback");
    revalidatePath("/feedback/review");
    revalidatePath(`/feedback/review/${feedbackId}`);
    revalidatePath(`/feedback/${feedbackId}`);
    return success(undefined);
  } catch (error: unknown) {
    return handleError(error, "feedback.review_failed");
  }
}

export async function addCommentAction(
  _previous: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  const user = await requirePermission("feedback:review");
  const parsed = feedbackCommentSchema.safeParse(formDataToObject(formData));
  if (!parsed.success) {
    const t = await getTranslations("feedback.errors");
    return failure(t("invalid"), zodFieldErrors(parsed.error));
  }
  try {
    await addFeedbackComment(
      user.principal,
      parsed.data.feedbackId,
      parsed.data.body,
      parsed.data.isInternal,
    );
    revalidatePath(`/feedback/review/${parsed.data.feedbackId}`);
    revalidatePath(`/feedback/${parsed.data.feedbackId}`);
    return success(undefined);
  } catch (error: unknown) {
    return handleError(error, "feedback.comment_failed");
  }
}
