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
import { createUserSchema, updateUserSchema } from "./schemas";
import {
  DuplicateEmailError,
  SelfLockoutError,
  createUser,
  resetUserPassword,
  updateUser,
} from "./service";

export interface UserActionData {
  id: string;
  /** Shown once to the administrator; never stored in plain text. */
  temporaryPassword?: string;
}

async function handleError(
  error: unknown,
  context: string,
): Promise<ActionResult<UserActionData>> {
  const t = await getTranslations("admin.users.errors");
  if (error instanceof ForbiddenError) return failure(t("forbidden"));
  if (error instanceof DuplicateEmailError)
    return failure(t("invalid"), { email: [t("duplicateEmail")] });
  if (error instanceof SelfLockoutError) return failure(t("selfLockout"));
  logger.error(context, error);
  return failure(t("generic"));
}

function revalidateUsers(userId?: string): void {
  revalidatePath("/admin/users");
  revalidatePath("/directory");
  if (userId) {
    revalidatePath(`/admin/users/${userId}`);
    revalidatePath(`/directory/${userId}`);
  }
}

export async function createUserAction(
  _previous: ActionResult<UserActionData>,
  formData: FormData,
): Promise<ActionResult<UserActionData>> {
  const admin = await requirePermission("employees:manage");
  const parsed = createUserSchema.safeParse(formDataToObject(formData));
  if (!parsed.success) {
    const t = await getTranslations("admin.users.errors");
    return failure(t("invalid"), zodFieldErrors(parsed.error));
  }
  try {
    const result = await createUser(admin.principal, parsed.data);
    revalidateUsers(result.id);
    return success({ id: result.id, temporaryPassword: result.temporaryPassword });
  } catch (error: unknown) {
    return handleError(error, "admin.users.create_failed");
  }
}

export async function updateUserAction(
  _previous: ActionResult<UserActionData>,
  formData: FormData,
): Promise<ActionResult<UserActionData>> {
  const admin = await requirePermission("employees:manage");
  const parsed = updateUserSchema.safeParse(formDataToObject(formData));
  if (!parsed.success) {
    const t = await getTranslations("admin.users.errors");
    return failure(t("invalid"), zodFieldErrors(parsed.error));
  }
  try {
    await updateUser(admin.principal, parsed.data);
    revalidateUsers(parsed.data.userId);
    return success({ id: parsed.data.userId });
  } catch (error: unknown) {
    return handleError(error, "admin.users.update_failed");
  }
}

export async function resetPasswordAction(
  userId: string,
): Promise<ActionResult<UserActionData>> {
  const admin = await requirePermission("employees:manage");
  try {
    const temporaryPassword = await resetUserPassword(admin.principal, userId);
    revalidateUsers(userId);
    return success({ id: userId, temporaryPassword });
  } catch (error: unknown) {
    return handleError(error, "admin.users.reset_failed");
  }
}
