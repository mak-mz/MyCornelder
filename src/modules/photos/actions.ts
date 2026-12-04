"use server";

import { revalidatePath } from "next/cache";
import { getTranslations } from "next-intl/server";
import { type ActionResult, failure, success } from "@/lib/actions";
import { requireUser } from "@/lib/auth/principal";
import { logger } from "@/lib/logger";
import { ForbiddenError } from "@/modules/authorization/policy";
import { PhotoValidationError } from "./image";
import { scheduleWalletSyncForUser } from "@/modules/cards/wallet/wallet-sync";
import { removeProfilePhoto, saveProfilePhoto } from "./service";

async function photoError(error: unknown): Promise<ActionResult> {
  const t = await getTranslations("photo.errors");
  if (error instanceof PhotoValidationError) return failure(t(error.code));
  if (error instanceof ForbiddenError) return failure(t("forbidden"));
  logger.error("profile.photo_failed", error);
  return failure(t("generic"));
}

/** Avatars appear in the shell, directory, dashboard and admin: refresh all. */
function revalidateEverywhere(): void {
  revalidatePath("/", "layout");
}

export async function uploadPhotoAction(
  targetUserId: string,
  _previous: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  const user = await requireUser();
  const file = formData.get("photo");
  if (!(file instanceof File) || file.size === 0) {
    const t = await getTranslations("photo.errors");
    return failure(t("missing"));
  }
  try {
    const bytes = new Uint8Array(await file.arrayBuffer());
    await saveProfilePhoto(user.principal, targetUserId, { bytes, type: file.type });
    // The photo is the Apple pass's thumbnail.
    await scheduleWalletSyncForUser(targetUserId);
    revalidateEverywhere();
    return success(undefined);
  } catch (error: unknown) {
    return photoError(error);
  }
}

export async function removePhotoAction(targetUserId: string): Promise<ActionResult> {
  const user = await requireUser();
  try {
    await removeProfilePhoto(user.principal, targetUserId);
    await scheduleWalletSyncForUser(targetUserId);
    revalidateEverywhere();
    return success(undefined);
  } catch (error: unknown) {
    return photoError(error);
  }
}
