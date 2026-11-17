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
import { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { logger } from "@/lib/logger";
import { parseDateInput } from "@/modules/oncall/schemas";
import { type WeeklyMenu, datesBetween, menuFromForm, menuSpan } from "./menu";
import { readMenuFile } from "./menu-reader";
import { type MenuUploadInput, menuUploadSchema, menuWeekError } from "./schemas";
import { translateAfterSave } from "@/modules/translations/service";

const ADMIN_PATH = "/admin/menu";

/** Today's dish shows on the home page as well, so refresh the whole layout. */
function refresh(): void {
  revalidatePath("/", "layout");
}

/** Prisma's JSON input: a plain value, or DbNull to clear the column. */
function menuValue(menu: WeeklyMenu | null) {
  return menu ? (JSON.parse(JSON.stringify(menu)) as object) : Prisma.DbNull;
}

async function deleteMedia(mediaId: string): Promise<void> {
  try {
    await db.mediaAsset.delete({ where: { id: mediaId } });
  } catch (error: unknown) {
    logger.warn("menu.media_delete_failed", { mediaId, error: String(error) });
  }
}

interface ResolvedUpload {
  weekStart: Date;
  weekEnd: Date;
  /** Undefined keeps the dishes already saved (same file, nothing new to read). */
  menu: WeeklyMenu | null | undefined;
}

type Resolution =
  { ok: true; upload: ResolvedUpload } | { ok: false; field: string; code: string };

/**
 * Reads the dishes from a newly uploaded file. The dates in the menu itself
 * win over the form's, as for the on-call table.
 */
async function resolveUpload(
  input: MenuUploadInput,
  previousMediaId: string | null,
): Promise<Resolution> {
  const media = await db.mediaAsset.findUnique({
    where: { id: input.mediaId },
    select: { kind: true, data: true },
  });
  if (!media) return { ok: false, field: "mediaId", code: "file_required" };
  const isNewFile = input.mediaId !== previousMediaId;
  const menu =
    isNewFile && media.data ? await readMenuFile(media.kind, media.data) : undefined;
  const span = menu ? menuSpan(menu) : null;
  const weekStart = (span && parseDateInput(span.start)) || input.weekStart;
  const weekEnd = (span && parseDateInput(span.end)) || input.weekEnd;
  const problem = menuWeekError(weekStart, weekEnd);
  if (problem || !weekStart || !weekEnd) {
    return {
      ok: false,
      field: problem === "invalid_date" && !weekStart ? "weekStart" : "weekEnd",
      code: problem ?? "invalid_date",
    };
  }
  return {
    ok: true,
    upload: { weekStart, weekEnd, menu: isNewFile ? (menu ?? null) : undefined },
  };
}

/** Saves the upload and returns the menu's id. */
async function saveUpload(
  input: MenuUploadInput,
  upload: ResolvedUpload,
  previousMediaId: string | null,
  actorId: string,
): Promise<string> {
  const data = {
    weekStart: upload.weekStart,
    weekEnd: upload.weekEnd,
    notes: input.notes,
    mediaId: input.mediaId,
    ...(upload.menu === undefined ? {} : { menu: menuValue(upload.menu) }),
  };
  if (!input.menuId) {
    const created = await db.mealMenu.create({
      data: { ...data, createdById: actorId },
      select: { id: true },
    });
    await writeAudit({
      actorId,
      action: "menu.publish",
      entityType: "MealMenu",
      entityId: created.id,
      metadata: { read: Boolean(upload.menu) },
    });
    translateAfterSave("mealMenu", created.id);
    return created.id;
  }
  await db.mealMenu.update({ where: { id: input.menuId }, data });
  if (previousMediaId && previousMediaId !== input.mediaId)
    await deleteMedia(previousMediaId);
  await writeAudit({
    actorId,
    action: "menu.update",
    entityType: "MealMenu",
    entityId: input.menuId,
  });
  translateAfterSave("mealMenu", input.menuId);
  return input.menuId;
}

/** Publishes (or replaces the file of) one week's menu, then opens its dishes for review. */
export async function saveMenuAction(
  _previous: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  const admin = await requirePermission("menu:manage");
  const t = await getTranslations("admin.menu");
  const parsed = menuUploadSchema.safeParse(formDataToObject(formData));
  if (!parsed.success) return failure(t("errors.invalid"), zodFieldErrors(parsed.error));
  let menuId: string;
  try {
    const existing = parsed.data.menuId
      ? await db.mealMenu.findUnique({
          where: { id: parsed.data.menuId },
          select: { mediaId: true },
        })
      : null;
    if (parsed.data.menuId && !existing) return failure(t("errors.notFound"));
    const previousMediaId = existing?.mediaId ?? null;
    const resolved = await resolveUpload(parsed.data, previousMediaId);
    if (!resolved.ok) {
      return failure(t("errors.invalid"), { [resolved.field]: [resolved.code] });
    }
    menuId = await saveUpload(parsed.data, resolved.upload, previousMediaId, admin.id);
  } catch (error: unknown) {
    logger.error("menu.save_failed", error);
    return failure(t("errors.generic"));
  }
  refresh();
  redirect(`${ADMIN_PATH}?edit=${menuId}&saved=menu`);
}

/** Saves the dishes typed or corrected in the editor. */
export async function saveMenuDishesAction(
  menuId: string,
  _previous: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  const admin = await requirePermission("menu:manage");
  const t = await getTranslations("admin.menu");
  try {
    const existing = await db.mealMenu.findUnique({
      where: { id: menuId },
      select: { weekStart: true, weekEnd: true },
    });
    if (!existing) return failure(t("errors.notFound"));
    const menu = menuFromForm(
      formData,
      datesBetween(existing.weekStart, existing.weekEnd),
    );
    await db.mealMenu.update({ where: { id: menuId }, data: { menu: menuValue(menu) } });
    await writeAudit({
      actorId: admin.id,
      action: "menu.dishes_update",
      entityType: "MealMenu",
      entityId: menuId,
      metadata: { days: menu.days.length },
    });
    translateAfterSave("mealMenu", menuId);
  } catch (error: unknown) {
    logger.error("menu.dishes_save_failed", error);
    return failure(t("errors.generic"));
  }
  refresh();
  redirect(`${ADMIN_PATH}?edit=${menuId}&saved=dishes`);
}

export async function deleteMenuAction(menuId: string): Promise<void> {
  const admin = await requirePermission("menu:manage");
  const removed = await db.mealMenu.delete({
    where: { id: menuId },
    select: { mediaId: true },
  });
  await deleteMedia(removed.mediaId);
  await writeAudit({
    actorId: admin.id,
    action: "menu.delete",
    entityType: "MealMenu",
    entityId: menuId,
  });
  refresh();
  redirect(ADMIN_PATH);
}
