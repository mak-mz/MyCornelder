"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { writeAudit } from "@/lib/audit";
import { requireUser } from "@/lib/auth/principal";
import { db } from "@/lib/db";
import { preferencesFromForm } from "./preferences";

/** Marks one notification as read; scoped to the current user so ids cannot be guessed. */
export async function markNotificationReadAction(id: string): Promise<void> {
  const user = await requireUser();
  await db.notification.updateMany({
    where: { id, userId: user.id, readAt: null },
    data: { readAt: new Date() },
  });
  revalidatePath("/notifications");
}

export async function markAllNotificationsReadAction(): Promise<void> {
  const user = await requireUser();
  await db.notification.updateMany({
    where: { userId: user.id, readAt: null },
    data: { readAt: new Date() },
  });
  revalidatePath("/notifications");
}

/** Saves the in-app notification choices from the settings page. */
export async function saveNotificationPreferencesAction(
  formData: FormData,
): Promise<void> {
  const user = await requireUser();
  const choices = preferencesFromForm(formData);
  await db.$transaction(
    choices.map(({ type, inApp }) =>
      db.notificationPreference.upsert({
        where: { userId_type: { userId: user.id, type } },
        update: { inApp },
        create: { userId: user.id, type, inApp },
      }),
    ),
  );
  await writeAudit({
    actorId: user.id,
    action: "notifications.preferences.update",
    entityType: "User",
    entityId: user.id,
    metadata: { off: choices.filter((c) => !c.inApp).map((c) => c.type) },
  });
  revalidatePath("/notifications/settings");
  redirect("/notifications/settings?saved=1");
}
