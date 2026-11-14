"use server";

import { getTranslations } from "next-intl/server";
import { type ActionResult, failure, success } from "@/lib/actions";
import { requireUser } from "@/lib/auth/principal";
import { logger } from "@/lib/logger";
import { ForbiddenError } from "@/modules/authorization/policy";
import { MediaValidationError } from "./process";
import { type SavedMedia, isMediaPurpose, saveMedia } from "./service";

/** Uploads one image or video for a form; the form then stores the returned id. */
export async function uploadMediaAction(
  formData: FormData,
): Promise<ActionResult<SavedMedia>> {
  const user = await requireUser();
  const t = await getTranslations("media.errors");
  const purpose = formData.get("purpose");
  const file = formData.get("file");
  if (!isMediaPurpose(purpose) || !(file instanceof File) || file.size === 0) {
    return failure(t("missing"));
  }
  try {
    return success(await saveMedia(user.principal, purpose, file));
  } catch (error: unknown) {
    if (error instanceof MediaValidationError) return failure(t(error.code));
    if (error instanceof ForbiddenError) return failure(t("forbidden"));
    logger.error("media.upload_failed", error);
    return failure(t("generic"));
  }
}
