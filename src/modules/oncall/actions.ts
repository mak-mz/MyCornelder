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
import { notifyAudience } from "@/modules/notifications/service";
import { parseContacts } from "./contacts";
import { EMERGENCY_CONTACTS_KEY } from "./queries";
import { type RosterInput, rosterSchema } from "./schemas";
import { formatWeekRange } from "./week";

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
async function announce(input: RosterInput, actorId: string): Promise<void> {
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

async function saveRoster(input: RosterInput, actorId: string): Promise<void> {
  const { rosterId, ...data } = input;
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
    await saveRoster(parsed.data, admin.id);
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
