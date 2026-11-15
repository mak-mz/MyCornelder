"use server";

import { revalidatePath } from "next/cache";
import { getTranslations } from "next-intl/server";
import { z } from "zod";
import { type ActionResult, failure, formDataToObject, success } from "@/lib/actions";
import { writeAudit } from "@/lib/audit";
import { requirePermission } from "@/lib/auth/principal";
import { db } from "@/lib/db";
import { logger } from "@/lib/logger";
import { translateAfterSave } from "@/modules/translations/service";

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullish()
    .transform((value) => (value ? value : null));

const slideSchema = z.object({
  mediaId: z.string().min(1),
  title: optionalText(120),
  subtitle: optionalText(240),
});

function refresh(): void {
  revalidatePath("/login");
  revalidatePath("/admin/login-hero");
}

export async function createSlideAction(
  _previous: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  const admin = await requirePermission("admin:settings");
  const t = await getTranslations("admin.loginHero");
  const parsed = slideSchema.safeParse(formDataToObject(formData));
  if (!parsed.success) return failure(t("errors.media"));

  const last = await db.loginSlide.aggregate({ _max: { sortOrder: true } });
  const slide = await db.loginSlide.create({
    data: { ...parsed.data, sortOrder: (last._max.sortOrder ?? -1) + 1 },
    select: { id: true },
  });
  await writeAudit({
    actorId: admin.id,
    action: "login_slide.create",
    entityType: "LoginSlide",
    entityId: slide.id,
  });
  translateAfterSave("loginSlide", slide.id);
  refresh();
  return success(undefined);
}

export async function toggleSlideAction(slideId: string): Promise<void> {
  const admin = await requirePermission("admin:settings");
  const slide = await db.loginSlide.findUnique({ where: { id: slideId } });
  if (!slide) return;
  await db.loginSlide.update({
    where: { id: slideId },
    data: { isActive: !slide.isActive },
  });
  await writeAudit({
    actorId: admin.id,
    action: "login_slide.update",
    entityType: "LoginSlide",
    entityId: slideId,
    metadata: { isActive: !slide.isActive },
  });
  refresh();
}

/** Swaps the slide with its neighbour above (-1) or below (+1). */
export async function moveSlideAction(slideId: string, direction: -1 | 1): Promise<void> {
  await requirePermission("admin:settings");
  const slides = await db.loginSlide.findMany({
    select: { id: true },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
  });
  const index = slides.findIndex((slide) => slide.id === slideId);
  const target = index + direction;
  if (index === -1 || target < 0 || target >= slides.length) return;
  const reordered = [...slides];
  [reordered[index], reordered[target]] = [reordered[target]!, reordered[index]!];
  await db.$transaction(
    reordered.map((slide, sortOrder) =>
      db.loginSlide.update({ where: { id: slide.id }, data: { sortOrder } }),
    ),
  );
  refresh();
}

export async function deleteSlideAction(slideId: string): Promise<void> {
  const admin = await requirePermission("admin:settings");
  const slide = await db.loginSlide.delete({
    where: { id: slideId },
    select: { mediaId: true },
  });
  // The file is only used by this slide; failing to remove it leaves an orphan, not an error.
  await db.mediaAsset.delete({ where: { id: slide.mediaId } }).catch((error: unknown) =>
    logger.warn("login_slide.media_cleanup_failed", {
      mediaId: slide.mediaId,
      error: String(error),
    }),
  );
  await writeAudit({
    actorId: admin.id,
    action: "login_slide.delete",
    entityType: "LoginSlide",
    entityId: slideId,
  });
  refresh();
}
