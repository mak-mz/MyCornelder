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
import { STATEMENT_KINDS } from "./kinds";

const statementSchema = z.object({
  kind: z.enum(STATEMENT_KINDS),
  title: z.string().trim().min(1).max(80),
  body: z.string().trim().min(1).max(400),
  mediaId: z
    .string()
    .trim()
    .nullish()
    .transform((value) => (value ? value : null)),
});

/** A replaced or removed poster is used by nothing else; drop the file. */
async function deleteOldMedia(mediaId: string | null | undefined): Promise<void> {
  if (!mediaId) return;
  await db.mediaAsset.delete({ where: { id: mediaId } }).catch((error: unknown) =>
    logger.warn("statement.media_cleanup_failed", { mediaId, error: String(error) }),
  );
}

function refresh(): void {
  revalidatePath("/");
  revalidatePath("/admin/statements");
}

/** Creates a statement (no id) or updates one (id bound by the edit form). */
export async function saveStatementAction(
  statementId: string | null,
  _previous: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  const admin = await requirePermission("admin:settings");
  const t = await getTranslations("admin.statements");
  const parsed = statementSchema.safeParse(formDataToObject(formData));
  if (!parsed.success) return failure(t("errors.invalid"));

  try {
    const previous = statementId
      ? await db.companyStatement.findUnique({
          where: { id: statementId },
          select: { mediaId: true },
        })
      : null;
    const saved = statementId
      ? await db.companyStatement.update({
          where: { id: statementId },
          data: parsed.data,
          select: { id: true },
        })
      : await db.companyStatement.create({
          data: {
            ...parsed.data,
            sortOrder:
              ((await db.companyStatement.aggregate({ _max: { sortOrder: true } }))._max
                .sortOrder ?? -1) + 1,
          },
          select: { id: true },
        });
    await writeAudit({
      actorId: admin.id,
      action: statementId ? "statement.update" : "statement.create",
      entityType: "CompanyStatement",
      entityId: saved.id,
    });
    if (previous?.mediaId !== parsed.data.mediaId) await deleteOldMedia(previous?.mediaId);
    translateAfterSave("statement", saved.id);
    refresh();
    return success(undefined);
  } catch (error: unknown) {
    logger.error("statement.save_failed", error, { statementId });
    return failure(t("errors.generic"));
  }
}

export async function toggleStatementAction(statementId: string): Promise<void> {
  const admin = await requirePermission("admin:settings");
  const statement = await db.companyStatement.findUnique({
    where: { id: statementId },
    select: { isActive: true },
  });
  if (!statement) return;
  await db.companyStatement.update({
    where: { id: statementId },
    data: { isActive: !statement.isActive },
  });
  await writeAudit({
    actorId: admin.id,
    action: "statement.update",
    entityType: "CompanyStatement",
    entityId: statementId,
    metadata: { isActive: !statement.isActive },
  });
  refresh();
}

/** Swaps the statement with its neighbour above (-1) or below (+1). */
export async function moveStatementAction(
  statementId: string,
  direction: -1 | 1,
): Promise<void> {
  await requirePermission("admin:settings");
  const rows = await db.companyStatement.findMany({
    select: { id: true },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
  });
  const index = rows.findIndex((row) => row.id === statementId);
  const target = index + direction;
  if (index === -1 || target < 0 || target >= rows.length) return;
  const reordered = rows.map((row, position) =>
    position === index ? rows[target]! : position === target ? rows[index]! : row,
  );
  await db.$transaction(
    reordered.map((row, sortOrder) =>
      db.companyStatement.update({ where: { id: row.id }, data: { sortOrder } }),
    ),
  );
  refresh();
}

export async function deleteStatementAction(statementId: string): Promise<void> {
  const admin = await requirePermission("admin:settings");
  const removed = await db.companyStatement.delete({
    where: { id: statementId },
    select: { mediaId: true },
  });
  await deleteOldMedia(removed.mediaId);
  await writeAudit({
    actorId: admin.id,
    action: "statement.delete",
    entityType: "CompanyStatement",
    entityId: statementId,
  });
  refresh();
}
