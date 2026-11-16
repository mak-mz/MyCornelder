"use server";

import { revalidatePath } from "next/cache";
import { getTranslations } from "next-intl/server";
import { type ActionResult, failure, success } from "@/lib/actions";
import { requirePermission } from "@/lib/auth/principal";
import { logger } from "@/lib/logger";
import { ForbiddenError } from "@/modules/authorization/policy";
import { saveDailyCaps } from "@/modules/play/activity";
import { MAX_DAILY_CAP, dailyCapsFromForm } from "@/modules/play/activity-rules";
import { invalidInput, pulseErrorMessage } from "./action-errors";
import { restoreGroup } from "./groups-service";
import { dismissReports, hideContent, restoreContent } from "./moderation-service";
import { moderationTargetSchema } from "./schemas";

/** CdM Pulse administration entry points; the services check permissions again. */

function refresh(): void {
  revalidatePath("/admin/pulse", "layout");
  revalidatePath("/pulse", "layout");
}

type TargetAction = typeof hideContent;

async function runOnTarget(
  action: TargetAction,
  kind: string,
  id: string,
  context: string,
): Promise<ActionResult> {
  const user = await requirePermission("pulse:moderate");
  const parsed = moderationTargetSchema.safeParse({ kind, id });
  if (!parsed.success) return invalidInput();
  try {
    await action(user.principal, parsed.data);
    refresh();
    return success(undefined);
  } catch (error: unknown) {
    return failure(await pulseErrorMessage(error, context));
  }
}

export async function hideContentAction(kind: string, id: string): Promise<ActionResult> {
  return runOnTarget(hideContent, kind, id, "pulse.moderation.hide_failed");
}

export async function restoreContentAction(
  kind: string,
  id: string,
): Promise<ActionResult> {
  return runOnTarget(restoreContent, kind, id, "pulse.moderation.restore_failed");
}

export async function dismissReportsAction(
  kind: string,
  id: string,
): Promise<ActionResult> {
  return runOnTarget(dismissReports, kind, id, "pulse.moderation.dismiss_failed");
}

export async function restoreGroupAction(groupId: string): Promise<ActionResult> {
  const user = await requirePermission("pulse:groups_manage");
  if (typeof groupId !== "string" || groupId.length === 0) return invalidInput();
  try {
    await restoreGroup(user.principal, groupId);
    refresh();
    return success(undefined);
  } catch (error: unknown) {
    return failure(await pulseErrorMessage(error, "pulse.group.restore_failed"));
  }
}

export async function saveDailyCapsAction(
  _previous: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  const user = await requirePermission("play:manage");
  const t = await getTranslations("pulseAdmin.points");
  const caps = dailyCapsFromForm(formData);
  if (!caps) return failure(t("invalid", { max: MAX_DAILY_CAP }));
  try {
    await saveDailyCaps(user.principal, caps);
    revalidatePath("/admin/pulse/points");
    return success(undefined);
  } catch (error: unknown) {
    if (error instanceof ForbiddenError) return failure(t("forbidden"));
    logger.error("play.activity.caps_failed", error);
    return failure(t("generic"));
  }
}
