"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import {
  type ActionResult,
  failure,
  formDataToObject,
  zodFieldErrors,
} from "@/lib/actions";
import { writeAudit } from "@/lib/audit";
import { requirePermission } from "@/lib/auth/principal";
import { db } from "@/lib/db";
import { logger } from "@/lib/logger";
import { campaignSchema } from "./schemas";
import { translateAfterSave } from "@/modules/translations/service";

function refresh(): void {
  revalidatePath("/");
  revalidatePath("/admin/campaigns");
}

export async function saveCampaignAction(
  _previous: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  const admin = await requirePermission("admin:settings");
  const t = await getTranslations("admin.campaigns");
  const parsed = campaignSchema.safeParse(formDataToObject(formData));
  if (!parsed.success) return failure(t("errors.invalid"), zodFieldErrors(parsed.error));
  const { campaignId, ...data } = parsed.data;

  try {
    if (campaignId) {
      await db.campaign.update({ where: { id: campaignId }, data });
      translateAfterSave("campaign", campaignId);
    } else {
      const created = await db.campaign.create({
        data: { ...data, createdById: admin.id },
        select: { id: true },
      });
      translateAfterSave("campaign", created.id);
      await writeAudit({
        actorId: admin.id,
        action: "campaign.create",
        entityType: "Campaign",
        entityId: created.id,
      });
    }
    if (campaignId) {
      await writeAudit({
        actorId: admin.id,
        action: "campaign.update",
        entityType: "Campaign",
        entityId: campaignId,
      });
    }
  } catch (error: unknown) {
    logger.error("campaign.save_failed", error);
    return failure(t("errors.generic"));
  }
  refresh();
  redirect("/admin/campaigns?saved=1");
}

export async function toggleCampaignAction(campaignId: string): Promise<void> {
  const admin = await requirePermission("admin:settings");
  const campaign = await db.campaign.findUnique({ where: { id: campaignId } });
  if (!campaign) return;
  await db.campaign.update({
    where: { id: campaignId },
    data: { isActive: !campaign.isActive },
  });
  await writeAudit({
    actorId: admin.id,
    action: "campaign.update",
    entityType: "Campaign",
    entityId: campaignId,
    metadata: { isActive: !campaign.isActive },
  });
  refresh();
}

export async function deleteCampaignAction(campaignId: string): Promise<void> {
  const admin = await requirePermission("admin:settings");
  await db.campaign.delete({ where: { id: campaignId } });
  await writeAudit({
    actorId: admin.id,
    action: "campaign.delete",
    entityType: "Campaign",
    entityId: campaignId,
  });
  refresh();
}
