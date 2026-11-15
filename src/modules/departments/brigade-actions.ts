"use server";

import { revalidatePath } from "next/cache";
import { getTranslations } from "next-intl/server";
import { type ActionResult, failure, formDataToObject, success } from "@/lib/actions";
import { writeAudit } from "@/lib/audit";
import { requireUser } from "@/lib/auth/principal";
import { db } from "@/lib/db";
import { logger } from "@/lib/logger";
import { canManageDepartment } from "./actions";
import { getBrigadeAdmin } from "./queries";
import { brigadeSchema, readAssignments } from "./schemas";

/** The org chart of every unit above may show this department's brigades. */
function refresh(): void {
  revalidatePath("/departments", "layout");
}

function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "P2002"
  );
}

/** Creates or renames a brigade and sets its chief (someone from the department). */
export async function saveBrigadeAction(
  _previous: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  const user = await requireUser();
  const t = await getTranslations("departments.brigades");
  const parsed = brigadeSchema.safeParse(formDataToObject(formData));
  if (!parsed.success) return failure(t("errors.invalid"));
  const { departmentId, brigadeId, name, leaderId } = parsed.data;
  if (!(await canManageDepartment(departmentId))) return failure(t("errors.forbidden"));

  const admin = await getBrigadeAdmin(departmentId);
  if (leaderId && !admin.people.some((person) => person.userId === leaderId)) {
    return failure(t("errors.invalid"));
  }
  if (brigadeId && !admin.brigades.some((brigade) => brigade.id === brigadeId)) {
    return failure(t("errors.forbidden"));
  }

  try {
    const saved = brigadeId
      ? await db.brigade.update({
          where: { id: brigadeId },
          data: { name, leaderId },
          select: { id: true },
        })
      : await db.brigade.create({
          data: { departmentId, name, leaderId, sortOrder: admin.brigades.length },
          select: { id: true },
        });
    // The chief belongs to the brigade they lead.
    if (leaderId) {
      await db.employeeProfile.update({
        where: { userId: leaderId },
        data: { brigadeId: saved.id },
      });
    }
    await writeAudit({
      actorId: user.id,
      action: brigadeId ? "brigade.update" : "brigade.create",
      entityType: "Brigade",
      entityId: saved.id,
      metadata: { departmentId, name },
    });
  } catch (error: unknown) {
    if (isUniqueViolation(error)) return failure(t("errors.duplicate"));
    logger.error("brigade.save_failed", error, { departmentId });
    return failure(t("errors.generic"));
  }
  refresh();
  return success(undefined);
}

export async function deleteBrigadeAction(brigadeId: string): Promise<void> {
  const user = await requireUser();
  const brigade = await db.brigade.findUnique({
    where: { id: brigadeId },
    select: { departmentId: true, name: true },
  });
  if (!brigade || !(await canManageDepartment(brigade.departmentId))) return;
  // Members are released (brigadeId set to null by the foreign key).
  await db.brigade.delete({ where: { id: brigadeId } });
  await writeAudit({
    actorId: user.id,
    action: "brigade.delete",
    entityType: "Brigade",
    entityId: brigadeId,
    metadata: { departmentId: brigade.departmentId, name: brigade.name },
  });
  refresh();
}

/** Places each person of the department in one of its brigades, or in none. */
export async function assignBrigadesAction(
  _previous: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  const user = await requireUser();
  const t = await getTranslations("departments.brigades");
  const departmentId = formData.get("departmentId");
  if (typeof departmentId !== "string" || !(await canManageDepartment(departmentId))) {
    return failure(t("errors.forbidden"));
  }

  const admin = await getBrigadeAdmin(departmentId);
  const brigadeIds = new Set(admin.brigades.map((brigade) => brigade.id));
  const current = new Map(
    admin.people.map((person) => [person.userId, person.brigadeId]),
  );
  const changes = [...readAssignments(formData)].filter(
    ([userId, brigadeId]) =>
      current.has(userId) &&
      (brigadeId === null || brigadeIds.has(brigadeId)) &&
      current.get(userId) !== brigadeId,
  );

  try {
    await db.$transaction(
      changes.map(([userId, brigadeId]) =>
        db.employeeProfile.update({ where: { userId }, data: { brigadeId } }),
      ),
    );
    if (changes.length > 0) {
      await writeAudit({
        actorId: user.id,
        action: "brigade.assign",
        entityType: "Department",
        entityId: departmentId,
        metadata: { changed: changes.length },
      });
    }
  } catch (error: unknown) {
    logger.error("brigade.assign_failed", error, { departmentId });
    return failure(t("errors.generic"));
  }
  refresh();
  return success(undefined);
}
