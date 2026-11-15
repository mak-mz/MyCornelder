"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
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
import { logger } from "@/lib/logger";
import { type ServiceLinkInput, serviceLinkSchema } from "./schemas";
import { translateAfterSave } from "@/modules/translations/service";

function revalidateServices(): void {
  revalidatePath("/");
  revalidatePath("/services");
  revalidatePath("/services/manage");
}

function visibilityRows(input: ServiceLinkInput) {
  if (input.audienceMode === "department") {
    return input.audienceDepartmentIds.map((departmentId) => ({
      type: "DEPARTMENT" as const,
      departmentId,
    }));
  }
  if (input.audienceMode === "role") {
    return input.audienceRoleKeys.map((roleKey) => ({ type: "ROLE" as const, roleKey }));
  }
  return [];
}

function linkData(input: ServiceLinkInput) {
  return {
    title: input.title,
    description: input.description,
    icon: input.icon,
    url: input.url,
    isExternal: input.isExternal,
    categoryId: input.categoryId,
    sortOrder: input.sortOrder,
    isActive: input.isActive,
  };
}

export async function saveServiceAction(
  _previous: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  const user = await requirePermission("services:manage");
  const t = await getTranslations("services.errors");
  const raw = formDataToObject(formData);
  const parsed = serviceLinkSchema.safeParse(raw);
  if (!parsed.success) {
    const fieldErrors = zodFieldErrors(parsed.error);
    if (fieldErrors.url?.includes("invalid_url")) fieldErrors.url = [t("invalidUrl")];
    return failure(t("invalid"), fieldErrors);
  }
  const serviceId =
    typeof raw.serviceId === "string" && raw.serviceId ? raw.serviceId : null;

  try {
    if (serviceId) {
      await db.$transaction([
        db.serviceLinkVisibility.deleteMany({ where: { linkId: serviceId } }),
        db.serviceLink.update({
          where: { id: serviceId },
          data: {
            ...linkData(parsed.data),
            visibility: { create: visibilityRows(parsed.data) },
          },
        }),
      ]);
      await writeAudit({
        actorId: user.id,
        action: "service.update",
        entityType: "ServiceLink",
        entityId: serviceId,
      });
      translateAfterSave("service", serviceId);
      revalidateServices();
      return success(undefined);
    }
    const created = await db.serviceLink.create({
      data: {
        ...linkData(parsed.data),
        visibility: { create: visibilityRows(parsed.data) },
      },
      select: { id: true },
    });
    await writeAudit({
      actorId: user.id,
      action: "service.create",
      entityType: "ServiceLink",
      entityId: created.id,
    });
    translateAfterSave("service", created.id);
    revalidateServices();
  } catch (error: unknown) {
    logger.error("services.save_failed", error);
    return failure(t("generic"));
  }
  redirect("/services/manage");
}

export async function deleteServiceAction(serviceId: string): Promise<void> {
  const user = await requirePermission("services:manage");
  try {
    await db.serviceLink.delete({ where: { id: serviceId } });
    await writeAudit({
      actorId: user.id,
      action: "service.delete",
      entityType: "ServiceLink",
      entityId: serviceId,
    });
    revalidateServices();
  } catch (error: unknown) {
    logger.error("services.delete_failed", error, { serviceId });
  }
  redirect("/services/manage");
}
