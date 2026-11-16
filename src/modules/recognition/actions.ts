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
import { ForbiddenError } from "@/modules/authorization/policy";
import {
  categorySchema,
  highlightSchema,
  moderationSchema,
  recognitionSchema,
} from "./schemas";
import {
  createRecognition,
  moderateRecognition,
  saveRecognitionCategory,
  setRecognitionHighlight,
} from "./service";

function revalidateRecognition(): void {
  revalidatePath("/");
  revalidatePath("/recognition");
  revalidatePath("/recognition/moderate");
  revalidatePath("/pulse");
}

export async function createRecognitionAction(
  _previous: ActionResult<{ approved: boolean }>,
  formData: FormData,
): Promise<ActionResult<{ approved: boolean }>> {
  const user = await requirePermission("recognition:create");
  const t = await getTranslations("recognition.errors");
  const parsed = recognitionSchema.safeParse(formDataToObject(formData));
  if (!parsed.success) return failure(t("invalid"), zodFieldErrors(parsed.error));
  try {
    const result = await createRecognition(user.principal, parsed.data);
    revalidateRecognition();
    return success({ approved: result.approved });
  } catch (error: unknown) {
    if (error instanceof ForbiddenError) return failure(t("forbidden"));
    logger.error("recognition.create_failed", error);
    return failure(t("generic"));
  }
}

/** Plain-form action for the moderation queue buttons. */
export async function moderateRecognitionAction(formData: FormData): Promise<void> {
  const user = await requirePermission("recognition:moderate");
  const parsed = moderationSchema.safeParse(formDataToObject(formData));
  if (!parsed.success) return;
  try {
    await moderateRecognition(user.principal, parsed.data.postId, parsed.data.decision);
    revalidateRecognition();
  } catch (error: unknown) {
    logger.error("recognition.moderate_failed", error, { postId: parsed.data.postId });
  }
}

/** Plain-form action: HR highlights a recognition (or removes the highlight). */
export async function highlightRecognitionAction(formData: FormData): Promise<void> {
  const user = await requirePermission("recognition:moderate");
  const parsed = highlightSchema.safeParse(formDataToObject(formData));
  if (!parsed.success) return;
  try {
    await setRecognitionHighlight(
      user.principal,
      parsed.data.postId,
      parsed.data.highlighted,
    );
    revalidateRecognition();
  } catch (error: unknown) {
    logger.error("recognition.highlight_failed", error, { postId: parsed.data.postId });
  }
}

export async function saveRecognitionCategoryAction(
  _previous: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  const user = await requirePermission("recognition:moderate");
  const t = await getTranslations("recognition.errors");
  const parsed = categorySchema.safeParse(formDataToObject(formData));
  if (!parsed.success) return failure(t("invalid"), zodFieldErrors(parsed.error));
  try {
    await saveRecognitionCategory(user.principal, parsed.data);
    revalidatePath("/recognition/categories");
    revalidatePath("/recognition");
    return success(undefined);
  } catch (error: unknown) {
    if (error instanceof ForbiddenError) return failure(t("forbidden"));
    logger.error("recognition.category_failed", error);
    return failure(t("generic"));
  }
}
