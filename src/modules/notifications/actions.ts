"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth/principal";
import { db } from "@/lib/db";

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
