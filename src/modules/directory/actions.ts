"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { getTranslations } from "next-intl/server";
import {
  type ActionResult,
  failure,
  formDataToObject,
  success,
  zodFieldErrors,
} from "@/lib/actions";
import { writeAudit } from "@/lib/audit";
import { requirePermission } from "@/lib/auth/principal";
import { db } from "@/lib/db";
import { LOCALE_COOKIE } from "@/i18n/request";
import { logger } from "@/lib/logger";
import { scheduleGoogleWalletSyncForUser } from "@/modules/cards/wallet/google-deps";
import { updateOwnProfileSchema } from "./schemas";

const ONE_YEAR_SECONDS = 60 * 60 * 24 * 365;

export async function updateOwnProfileAction(
  _previous: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  const user = await requirePermission("profile:update_own");
  const t = await getTranslations("profile");

  const parsed = updateOwnProfileSchema.safeParse(formDataToObject(formData));
  if (!parsed.success) {
    return failure(t("errors.invalid"), zodFieldErrors(parsed.error));
  }
  const { locale, ...profile } = parsed.data;

  try {
    await db.$transaction([
      db.employeeProfile.update({ where: { userId: user.id }, data: profile }),
      db.user.update({ where: { id: user.id }, data: { locale } }),
    ]);
    await writeAudit({
      actorId: user.id,
      action: "user.update",
      entityType: "EmployeeProfile",
      entityId: user.id,
      metadata: { fields: Object.keys(profile), locale },
    });
    (await cookies()).set(LOCALE_COOKIE, locale, {
      path: "/",
      maxAge: ONE_YEAR_SECONDS,
      sameSite: "lax",
      httpOnly: true,
    });
    revalidatePath("/profile");
    revalidatePath(`/directory/${user.id}`);
    await scheduleGoogleWalletSyncForUser(user.id);
    return success(undefined);
  } catch (error: unknown) {
    logger.error("profile.update_failed", error, { userId: user.id });
    return failure(t("errors.generic"));
  }
}
