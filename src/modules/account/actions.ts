"use server";

import { getTranslations } from "next-intl/server";
import {
  type ActionResult,
  failure,
  formDataToObject,
  zodFieldErrors,
} from "@/lib/actions";
import { writeAudit } from "@/lib/audit";
import { signOut } from "@/lib/auth";
import { hashPassword, verifyPassword } from "@/lib/auth/password";
import { requireUser } from "@/lib/auth/principal";
import { db } from "@/lib/db";
import { logger } from "@/lib/logger";
import { changePasswordSchema, passwordPolicyViolations } from "./password-policy";

/**
 * Changes the signed-in user's password. On success every existing session —
 * including this one — becomes invalid (see getCurrentUser), so the user is
 * signed out and asked to log in with the new password.
 */
export async function changePasswordAction(
  _previous: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  const user = await requireUser();
  const t = await getTranslations("account.errors");
  const parsed = changePasswordSchema.safeParse(formDataToObject(formData));
  if (!parsed.success) {
    const fieldErrors = zodFieldErrors(parsed.error);
    const translated = Object.fromEntries(
      Object.entries(fieldErrors).map(([key, messages]) => [
        key,
        messages.map((m) => (["mismatch", "same_as_current"].includes(m) ? t(m) : m)),
      ]),
    );
    return failure(t("invalid"), translated);
  }

  const violations = passwordPolicyViolations(parsed.data.newPassword, user.email);
  if (violations.length > 0) {
    return failure(t("invalid"), {
      newPassword: violations.map((rule) => t(`policy.${rule}`)),
    });
  }

  const record = await db.user.findUnique({
    where: { id: user.id },
    select: { passwordHash: true },
  });
  const currentOk = record?.passwordHash
    ? await verifyPassword(record.passwordHash, parsed.data.currentPassword)
    : false;
  if (!currentOk) {
    await writeAudit({ actorId: user.id, action: "auth.password.change_failed" });
    return failure(t("invalid"), { currentPassword: [t("currentWrong")] });
  }

  try {
    await db.user.update({
      where: { id: user.id },
      data: {
        passwordHash: await hashPassword(parsed.data.newPassword),
        mustChangePassword: false,
        passwordChangedAt: new Date(),
      },
    });
    await writeAudit({ actorId: user.id, action: "auth.password.changed" });
  } catch (error: unknown) {
    logger.error("account.password_change_failed", error, { userId: user.id });
    return failure(t("generic"));
  }
  await signOut({ redirectTo: "/login?passwordChanged=1" });
  return failure(t("generic"));
}
