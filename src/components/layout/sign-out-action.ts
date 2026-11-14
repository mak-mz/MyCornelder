"use server";

import { writeAudit } from "@/lib/audit";
import { signOut } from "@/lib/auth";
import { getCurrentUser } from "@/lib/auth/principal";

export async function signOutAction(): Promise<void> {
  const user = await getCurrentUser();
  if (user) {
    await writeAudit({ actorId: user.id, action: "auth.logout" });
  }
  await signOut({ redirectTo: "/login" });
}
