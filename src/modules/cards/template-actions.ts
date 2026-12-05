"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import { type ActionResult, failure, success } from "@/lib/actions";
import { writeAudit } from "@/lib/audit";
import { requirePermission } from "@/lib/auth/principal";
import { db } from "@/lib/db";
import { isForeignKeyViolation } from "@/lib/db-errors";
import { logger } from "@/lib/logger";
import { DEFAULT_CARD_TEMPLATE } from "./defaults";
import { safeText } from "./schemas";
import {
  type TemplateDraft,
  assignmentConflict,
  defaultChangeError,
  parseTemplateDraft,
} from "./template-designer";
import { listAssignedTemplates } from "./template-queries";
import { templateContentChanged } from "./wallet/sync-runner";
import { scheduleWalletSyncFor } from "./wallet/wallet-sync";

const recordId = z.string().regex(/^[a-z0-9]{1,64}$/i);
const PERMISSION = "cards:manage_templates";

async function errors() {
  return getTranslations("adminCards.templates.errors");
}

type Translate = Awaited<ReturnType<typeof errors>>;

/**
 * Every template write takes this transaction-scoped lock first and re-reads
 * what it checks, so "exactly one default" and "one live template per
 * department and location" hold when two administrators save at once.
 */
const TEMPLATE_WRITE_LOCK = 0x43444d54; // "CDMT"

async function lockTemplates(tx: Prisma.TransactionClient): Promise<void> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(${TEMPLATE_WRITE_LOCK}::bigint)`;
}

/** Thrown inside a template transaction to roll it back with a message for the user. */
class TemplateRefusal extends Error {}

/** Runs a locked template write; a refusal comes back as its message, success as null. */
function lockedWrite(
  write: (tx: Prisma.TransactionClient) => Promise<void>,
): Promise<string | null> {
  return db
    .$transaction(async (tx) => {
      await lockTemplates(tx);
      await write(tx);
      return null;
    })
    .catch((error: unknown) => {
      if (error instanceof TemplateRefusal) return error.message;
      throw error;
    });
}

function revalidateTemplates(): void {
  revalidatePath("/admin/cards", "layout");
}

const createInput = z.object({
  name: safeText(80),
  copyFrom: recordId.optional(),
});

/**
 * Creates a template: a copy of another one (`copyFrom`), or the built-in
 * Cornelder design. It starts unassigned and not the default.
 */
export async function createTemplateAction(
  _previous: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  const user = await requirePermission(PERMISSION);
  const t = await errors();
  const input = createInput.safeParse({
    name: formData.get("name"),
    copyFrom: formData.get("copyFrom") || undefined,
  });
  if (!input.success) return failure(t("name"));

  const source = input.data.copyFrom
    ? await db.cardTemplate.findUnique({
        where: { id: input.data.copyFrom },
        select: { brand: true, fields: true, wallet: true, qr: true },
      })
    : null;
  if (input.data.copyFrom && !source) return failure(t("notFound"));
  const content = source ?? {
    ...DEFAULT_CARD_TEMPLATE,
    fields: [...DEFAULT_CARD_TEMPLATE.fields],
  };

  let id: string;
  try {
    const created = await db.cardTemplate.create({
      data: {
        name: input.data.name,
        brand: content.brand ?? {},
        fields: content.fields ?? [],
        wallet: content.wallet ?? {},
        qr: content.qr ?? {},
      },
      select: { id: true },
    });
    id = created.id;
  } catch (error: unknown) {
    logger.error("cards.template_create_failed", error);
    return failure(t("generic"));
  }
  await writeAudit({
    actorId: user.id,
    action: "cards.template.create",
    entityType: "CardTemplate",
    entityId: id,
    metadata: { name: input.data.name, copyFrom: input.data.copyFrom ?? null },
  });
  revalidateTemplates();
  redirect(`/admin/cards/templates/${id}`);
}

export interface SavedTemplate {
  version: number;
}

const saveInput = z.object({
  templateId: recordId,
  version: z.coerce.number().int().positive(),
  draft: z.string(),
});

/** Why a valid draft cannot be saved, read inside the locked transaction, or null. */
async function saveRefusal(
  tx: Prisma.TransactionClient,
  templateId: string,
  draft: TemplateDraft,
  t: Translate,
): Promise<string | null> {
  const current = await tx.cardTemplate.findUnique({
    where: { id: templateId },
    select: { isDefault: true, archivedAt: true },
  });
  if (!current) return t("notFound");
  const defaultError = defaultChangeError(
    { isDefault: current.isDefault, archived: current.archivedAt !== null },
    draft.isDefault,
  );
  if (defaultError) return t(defaultError);
  const clash = assignmentConflict(
    { id: templateId, departmentId: draft.departmentId, locationId: draft.locationId },
    current.archivedAt ? [] : await listAssignedTemplates(tx),
  );
  return clash ? t("assignmentTaken", { name: clash }) : null;
}

/**
 * Writes the draft if nobody saved the template since the designer loaded it
 * (`version`). Making it the default takes that role from the previous
 * default, whose version moves on too so an open designer cannot take it back.
 */
function writeTemplate(
  id: string,
  version: number,
  draft: TemplateDraft,
  t: Translate,
): Promise<string | null> {
  const { name, isDefault, departmentId, locationId, brand, fields, wallet, qr } = draft;
  return lockedWrite(async (tx) => {
    const refusal = await saveRefusal(tx, id, draft, t);
    if (refusal) throw new TemplateRefusal(refusal);
    if (isDefault) {
      await tx.cardTemplate.updateMany({
        where: { isDefault: true, id: { not: id } },
        data: { isDefault: false, version: { increment: 1 } },
      });
    }
    const { count } = await tx.cardTemplate.updateMany({
      where: { id, version },
      data: {
        name,
        isDefault,
        departmentId,
        locationId,
        brand,
        fields,
        wallet,
        qr,
        version: { increment: 1 },
      },
    });
    if (count === 0) throw new TemplateRefusal(t("changed"));
  });
}

/** Saves the designer's draft (JSON in `draft`) over the version it was based on. */
export async function saveTemplateAction(
  _previous: ActionResult<SavedTemplate>,
  formData: FormData,
): Promise<ActionResult<SavedTemplate>> {
  const user = await requirePermission(PERMISSION);
  const t = await errors();
  const input = saveInput.safeParse(Object.fromEntries(formData));
  if (!input.success) return failure(t("generic"));
  const { templateId, version } = input.data;

  const draft = parseTemplateDraft(input.data.draft);
  if (!draft.ok) {
    const fieldErrors = Object.fromEntries(
      Object.entries(draft.errors).map(([path, code]) => [path, [code]]),
    );
    return failure(t("invalid"), fieldErrors);
  }
  // Unreadable counts as changed: the passes are synced rather than left behind.
  const before = await db.cardTemplate
    .findUnique({
      where: { id: templateId },
      select: { brand: true, fields: true, wallet: true, qr: true },
    })
    .catch(() => null);
  try {
    const refusal = await writeTemplate(templateId, version, draft.value, t);
    if (refusal) return failure(refusal);
  } catch (error: unknown) {
    if (isForeignKeyViolation(error)) return failure(t("assignmentGone"));
    logger.error("cards.template_save_failed", error, { templateId });
    return failure(t("generic"));
  }
  await writeAudit({
    actorId: user.id,
    action: "cards.template.update",
    entityType: "CardTemplate",
    entityId: templateId,
    metadata: { version: version + 1, isDefault: draft.value.isDefault },
  });
  // Its cards' passes follow only a change they show (not name, default, assignment).
  if (templateContentChanged(before, draft.value)) {
    await scheduleWalletSyncFor({ templateId });
  }
  revalidateTemplates();
  return success({ version: version + 1 });
}

const archiveInput = z.object({
  templateId: recordId,
  archive: z.enum(["yes", "no"]),
});

/** Archives or restores inside the lock; the default is never archived. */
function setArchived(id: string, archive: boolean, t: Translate): Promise<string | null> {
  return lockedWrite(async (tx) => {
    const template = await tx.cardTemplate.findUnique({
      where: { id },
      select: { isDefault: true, departmentId: true, locationId: true },
    });
    if (!template) throw new TemplateRefusal(t("notFound"));
    if (archive && template.isDefault) throw new TemplateRefusal(t("archiveDefault"));
    if (!archive) {
      const clash = assignmentConflict(
        { id, ...template },
        await listAssignedTemplates(tx),
      );
      if (clash) throw new TemplateRefusal(t("assignmentTaken", { name: clash }));
    }
    await tx.cardTemplate.update({
      where: { id },
      data: { archivedAt: archive ? new Date() : null, version: { increment: 1 } },
    });
  });
}

/**
 * Archives a template (no longer offered for new or moved cards; cards on it
 * keep it) or brings it back.
 */
export async function archiveTemplateAction(
  _previous: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  const user = await requirePermission(PERMISSION);
  const t = await errors();
  const input = archiveInput.safeParse(Object.fromEntries(formData));
  if (!input.success) return failure(t("generic"));
  const { templateId } = input.data;
  const archive = input.data.archive === "yes";

  try {
    const refusal = await setArchived(templateId, archive, t);
    if (refusal) return failure(refusal);
  } catch (error: unknown) {
    logger.error("cards.template_archive_failed", error, { id: templateId });
    return failure(t("generic"));
  }
  await writeAudit({
    actorId: user.id,
    action: archive ? "cards.template.archive" : "cards.template.restore",
    entityType: "CardTemplate",
    entityId: templateId,
  });
  revalidateTemplates();
  return success(undefined);
}
