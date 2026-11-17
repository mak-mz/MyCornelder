"use server";

import { revalidatePath } from "next/cache";
import { getTranslations } from "next-intl/server";
import { type ActionResult, failure, formDataToObject, success } from "@/lib/actions";
import { writeAudit } from "@/lib/audit";
import { requireUser } from "@/lib/auth/principal";
import { db } from "@/lib/db";
import { logger } from "@/lib/logger";
import { maputoToday } from "@/modules/dashboard/queries";
import { notifyUsers } from "@/modules/notifications/service";
import { celebrationYear, congratulationSchema, isValidOccasionYear } from "./rules";
import { translateAfterSave } from "@/modules/translations/service";

export interface SentCongratulation {
  count: number;
}

/**
 * Saves a congratulation on the celebrated person's profile. Sending again in
 * the same year replaces the earlier message instead of adding another.
 */
export async function sendCongratulationAction(
  _previous: ActionResult<SentCongratulation>,
  formData: FormData,
): Promise<ActionResult<SentCongratulation>> {
  const user = await requireUser();
  const t = await getTranslations("congratulations");
  const parsed = congratulationSchema.safeParse(formDataToObject(formData));
  if (!parsed.success) return failure(t("errors.message"));
  const { recipientId, occasion, message } = parsed.data;
  if (recipientId === user.id) return failure(t("errors.self"));

  const profile = await db.employeeProfile.findFirst({
    where: { userId: recipientId, user: { status: "ACTIVE", deletedAt: null } },
    select: {
      displayName: true,
      birthDate: true,
      hireDate: true,
      showBirthday: true,
      showHireDate: true,
    },
  });
  const date =
    occasion === "BIRTHDAY"
      ? profile?.showBirthday && profile.birthDate
      : profile?.showHireDate && profile.hireDate;
  const year = date ? celebrationYear(date, maputoToday(new Date())) : null;
  if (!date || year === null || !isValidOccasionYear(occasion, date, year)) {
    return failure(t("errors.notCelebrating"));
  }

  try {
    const key = { recipientId, authorId: user.id, occasion, year };
    const existing = await db.congratulation.findUnique({
      where: { recipientId_authorId_occasion_year: key },
      select: { id: true },
    });
    const saved = await db.congratulation.upsert({
      where: { recipientId_authorId_occasion_year: key },
      create: { ...key, message },
      update: { message },
      select: { id: true },
    });
    translateAfterSave("congratulation", saved.id);
    if (!existing) {
      await notifyUsers(
        [recipientId],
        {
          type: "RECOGNITION",
          title: t("notification", { name: user.firstName }),
          body: message,
          href: `/directory/${recipientId}#parabens`,
        },
        user.id,
      );
    }
    await writeAudit({
      actorId: user.id,
      action: existing ? "congratulation.update" : "congratulation.create",
      entityType: "Congratulation",
      entityId: saved.id,
    });
    const count = await db.congratulation.count({
      where: { recipientId, occasion, year },
    });
    revalidatePath(`/directory/${recipientId}`);
    revalidatePath("/");
    return success({ count });
  } catch (error: unknown) {
    logger.error("congratulation.save_failed", error, { recipientId, occasion });
    return failure(t("errors.generic"));
  }
}
