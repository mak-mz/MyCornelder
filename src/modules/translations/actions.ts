"use server";

import { revalidatePath } from "next/cache";
import { getTranslations } from "next-intl/server";
import { type ActionResult, failure, success } from "@/lib/actions";
import { writeAudit } from "@/lib/audit";
import { requireUser } from "@/lib/auth/principal";
import { logger } from "@/lib/logger";
import type { PermissionKey } from "@/modules/authorization/permissions";
import { can } from "@/modules/authorization/policy";
import { type FieldValues, TRANSLATABLE, isTranslatableType } from "./fields";
import { saveEditedTranslation, translateBacklog } from "./service";

/** Who may edit the English version: the same people who edit the content. */
const EDITORS: Record<string, readonly PermissionKey[]> = {
  article: ["news:create", "news:manage_department", "news:publish"],
  event: ["events:manage", "events:manage_department"],
  service: ["services:manage"],
  document: ["documents:manage", "documents:upload"],
  department: ["departments:manage", "departments:manage_own"],
  campaign: ["admin:settings"],
  loginSlide: ["admin:settings"],
  recognition: ["recognition:moderate"],
  serviceCategory: ["admin:settings"],
  newsCategory: ["admin:settings"],
  feedbackCategory: ["admin:settings"],
  folder: ["admin:settings"],
  statement: ["admin:settings"],
  playChallenge: ["play:manage"],
  playCategory: ["play:manage"],
  playBadge: ["play:manage"],
  playLevel: ["play:manage"],
};

/** Saves the English typed by a person; empty fields return to automatic translation. */
export async function saveTranslationAction(
  type: string,
  id: string,
  _previous: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  const user = await requireUser();
  const t = await getTranslations("translation.errors");
  if (!isTranslatableType(type)) return failure(t("generic"));
  if (!(EDITORS[type] ?? []).some((permission) => can(user.principal, permission))) {
    return failure(t("forbidden"));
  }
  const english: FieldValues = Object.fromEntries(
    TRANSLATABLE[type].map((field) => [field, String(formData.get(field) ?? "")]),
  );
  try {
    await saveEditedTranslation(type, id, formData.get("reset") === "1" ? {} : english);
    await writeAudit({
      actorId: user.id,
      action: "translation.update",
      entityType: type,
      entityId: id,
      metadata: { reset: formData.get("reset") === "1" },
    });
    revalidatePath("/", "layout");
    return success(undefined);
  } catch (error: unknown) {
    logger.error("translation.save_failed", error, { type, id });
    return failure(t("generic"));
  }
}

export interface BacklogActionData {
  translated: number;
  remaining: number;
}

/** Translates a batch of existing content (administrators). */
export async function translateBacklogAction(): Promise<ActionResult<BacklogActionData>> {
  const user = await requireUser();
  const t = await getTranslations("translation.errors");
  if (!can(user.principal, "admin:settings")) return failure(t("forbidden"));
  try {
    const result = await translateBacklog(BACKLOG_BATCH);
    await writeAudit({
      actorId: user.id,
      action: "translation.backlog",
      entityType: "ContentTranslation",
      metadata: { ...result },
    });
    revalidatePath("/", "layout");
    return success(result);
  } catch (error: unknown) {
    logger.error("translation.backlog_failed", error);
    return failure(t("generic"));
  }
}

/** Records per click; keeps one request well inside the hosting time limit. */
const BACKLOG_BATCH = 15;
