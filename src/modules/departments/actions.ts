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
import { writeAudit } from "@/lib/audit";
import { requireUser } from "@/lib/auth/principal";
import { db } from "@/lib/db";
import { logger } from "@/lib/logger";
import { can, canInDepartment } from "@/modules/authorization/policy";
import { updateDepartmentSchema } from "./schemas";
import { translateAfterSave } from "@/modules/translations/service";

/** Company-wide managers, or a Department Manager scoped to this department. */
export async function canManageDepartment(departmentId: string): Promise<boolean> {
  const user = await requireUser();
  return (
    can(user.principal, "departments:manage") ||
    canInDepartment(user.principal, "departments:manage_own", departmentId)
  );
}

export async function updateDepartmentAction(
  _previous: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  const user = await requireUser();
  const t = await getTranslations("departments");

  const parsed = updateDepartmentSchema.safeParse(formDataToObject(formData));
  if (!parsed.success) return failure(t("errors.invalid"), zodFieldErrors(parsed.error));

  const { departmentId, ...data } = parsed.data;
  if (!(await canManageDepartment(departmentId))) return failure(t("errors.forbidden"));

  try {
    const department = await db.department.update({
      where: { id: departmentId },
      data,
      select: { slug: true },
    });
    await writeAudit({
      actorId: user.id,
      action: "department.update",
      entityType: "Department",
      entityId: departmentId,
      metadata: { fields: Object.keys(data) },
    });
    translateAfterSave("department", departmentId);
    revalidatePath("/departments");
    revalidatePath(`/departments/${department.slug}`);
    return success(undefined);
  } catch (error: unknown) {
    logger.error("department.update_failed", error, { departmentId });
    return failure(t("errors.generic"));
  }
}
