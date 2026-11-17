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
import { notifyAudience } from "@/modules/notifications/service";
import { parseContacts } from "./contacts";
import { EMERGENCY_CONTACTS_KEY } from "./queries";
import { readRosterPdf } from "./pdf-extract";
import type { RosterTable } from "./pdf-table";
import { type RosterInput, parseDateInput, rosterSchema, weekError } from "./schemas";
import { formatWeekRange } from "./week";
import { translateAfterSave } from "@/modules/translations/service";

const ADMIN_PATH = "/admin/on-call";

/** The table shows in the sidebar of every page, so refresh the whole layout. */
function refresh(): void {
  revalidatePath("/", "layout");
}

async function deleteMedia(mediaId: string): Promise<void> {
  try {
    await db.mediaAsset.delete({ where: { id: mediaId } });
  } catch (error: unknown) {
    logger.warn("oncall.media_delete_failed", { mediaId, error: String(error) });
  }
}

/** Tells everyone a new table is out; failures never undo the publication. */
async function announce(input: ResolvedRoster, actorId: string): Promise<void> {
  const t = await getTranslations("onCall.notification");
  await notifyAudience(
    { mode: "all", departmentIds: [], locationIds: [], roleKeys: [] },
    {
      type: "ANNOUNCEMENT",
      title: t("title"),
      body: t("body", { week: formatWeekRange(input.weekStart, input.weekEnd, "pt") }),
      href: "/on-call",
    },
    actorId,
  );
}

/** A roster ready to store: dates settled and, for a PDF, its table read. */
interface ResolvedRoster {
  rosterId: string | null;
  weekStart: Date;
  weekEnd: Date;
  notes: string | null;
  mediaId: string;
  table: RosterTable | null;
}

type Resolution =
  { ok: true; roster: ResolvedRoster } | { ok: false; field: string; code: string };

/**
 * Reads the table from an uploaded PDF. Its dates ("06.11 - 08.11.2026") are
 * the week the document covers, so they win over the form's.
 */
async function resolveRoster(input: RosterInput): Promise<Resolution> {
  const media = await db.mediaAsset.findUnique({
    where: { id: input.mediaId },
    select: { kind: true, data: true },
  });
  if (!media) return { ok: false, field: "mediaId", code: "file_required" };
  const table =
    media.kind === "pdf" && media.data ? await readRosterPdf(media.data) : null;
  const weekStart =
    (table?.weekStart && parseDateInput(table.weekStart)) || input.weekStart;
  const weekEnd = (table?.weekEnd && parseDateInput(table.weekEnd)) || input.weekEnd;
  const problem = weekError(weekStart, weekEnd);
  if (problem || !weekStart || !weekEnd) {
    return {
      ok: false,
      field: problem === "invalid_date" && !weekStart ? "weekStart" : "weekEnd",
      code: problem ?? "invalid_date",
    };
  }
  return {
    ok: true,
    roster: {
      rosterId: input.rosterId,
      weekStart,
      weekEnd,
      notes: input.notes,
      mediaId: input.mediaId,
      table,
    },
  };
}

/** Prisma's JSON input: a plain value, or DbNull to clear the column. */
function tableValue(table: RosterTable | null) {
  return table ? (JSON.parse(JSON.stringify(table)) as object) : Prisma.DbNull;
}

async function saveRoster(input: ResolvedRoster, actorId: string): Promise<void> {
  const { rosterId, table, ...rest } = input;
  const data = { ...rest, table: tableValue(table) };
  if (!rosterId) {
    const created = await db.onCallRoster.create({
      data: { ...data, createdById: actorId },
      select: { id: true },
    });
    await writeAudit({
      actorId,
      action: "oncall.publish",
      entityType: "OnCallRoster",
      entityId: created.id,
    });
    translateAfterSave("onCallRoster", created.id);
    await announce(input, actorId);
    return;
  }
  const previous = await db.onCallRoster.findUnique({
    where: { id: rosterId },
    select: { mediaId: true },
  });
  await db.onCallRoster.update({ where: { id: rosterId }, data });
  if (previous && previous.mediaId !== data.mediaId) await deleteMedia(previous.mediaId);
  await writeAudit({
    actorId,
    action: "oncall.update",
    entityType: "OnCallRoster",
    entityId: rosterId,
  });
  translateAfterSave("onCallRoster", rosterId);
}

export async function saveRosterAction(
  _previous: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  const admin = await requirePermission("oncall:manage");
  const t = await getTranslations("admin.onCall");
  const parsed = rosterSchema.safeParse(formDataToObject(formData));
  if (!parsed.success) return failure(t("errors.invalid"), zodFieldErrors(parsed.error));
  try {
    const resolved = await resolveRoster(parsed.data);
    if (!resolved.ok) {
      return failure(t("errors.invalid"), { [resolved.field]: [resolved.code] });
    }
    await saveRoster(resolved.roster, admin.id);
  } catch (error: unknown) {
    logger.error("oncall.save_failed", error);
    return failure(t("errors.generic"));
  }
  refresh();
  redirect(`${ADMIN_PATH}?saved=roster`);
}

export async function deleteRosterAction(rosterId: string): Promise<void> {
  const admin = await requirePermission("oncall:manage");
  const removed = await db.onCallRoster.delete({
    where: { id: rosterId },
    select: { mediaId: true },
  });
  await deleteMedia(removed.mediaId);
  await writeAudit({
    actorId: admin.id,
    action: "oncall.delete",
    entityType: "OnCallRoster",
    entityId: rosterId,
  });
  refresh();
}

export async function saveContactsAction(
  _previous: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  const admin = await requirePermission("oncall:manage");
  const t = await getTranslations("admin.onCall");
  const text = formData.get("contacts");
  const parsed = parseContacts(typeof text === "string" ? text : "");
  if (!parsed.ok) {
    return failure(t("errors.contactLine", { line: parsed.line }), {
      contacts: ["contact_line"],
    });
  }
  // Plain object literals: Prisma's JSON input type rejects named interfaces.
  const value = parsed.contacts.map(({ label, phone }) => ({ label, phone }));
  try {
    await db.setting.upsert({
      where: { key: EMERGENCY_CONTACTS_KEY },
      update: { value, updatedById: admin.id },
      create: {
        key: EMERGENCY_CONTACTS_KEY,
        value,
        updatedById: admin.id,
      },
    });
    await writeAudit({
      actorId: admin.id,
      action: "settings.update",
      entityType: "Setting",
      metadata: { [EMERGENCY_CONTACTS_KEY]: value.length },
    });
  } catch (error: unknown) {
    logger.error("oncall.contacts_save_failed", error);
    return failure(t("errors.generic"));
  }
  refresh();
  redirect(`${ADMIN_PATH}?saved=contacts`);
}
