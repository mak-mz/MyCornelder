"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { z } from "zod";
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
import { slugify, uniqueSlug } from "@/lib/slug";
import { ALL_PERMISSION_KEYS } from "@/modules/authorization/permissions";
import {
  BOOLEAN_SETTING_KEYS,
  birthdaySettingsSchema,
  saveBirthdaySettings,
  saveBooleanSettings,
  saveHiddenNavItems,
} from "@/modules/settings/service";
import { HIDEABLE_NAV_KEYS } from "@/components/layout/nav-items";
import { translateAfterSave } from "@/modules/translations/service";
import {
  DEPARTMENT_KINDS,
  ORG_POSITIONS,
  createsCycle,
} from "@/modules/departments/organogram";
import { CHART_NOTE_MAX_LENGTH } from "@/modules/departments/position-holders";
import { saveChartNote, savePositionHolders } from "@/modules/departments/positions";
import {
  scheduleWalletSync,
  scheduleWalletSyncFor,
  walletCardIdsBefore,
} from "@/modules/cards/wallet/wallet-sync";

const checkbox = z.preprocess((value) => value === "on" || value === true, z.boolean());
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((value) => (value === "" ? null : value))
    .nullable();

// ───────────────────────────── Role permissions ─────────────────────────────

const rolePermissionsSchema = z.object({
  roleKey: z.string().min(1),
  permissions: z.preprocess(
    (value) => (value === undefined ? [] : Array.isArray(value) ? value : [value]),
    z.array(z.enum(ALL_PERMISSION_KEYS as [string, ...string[]])),
  ),
});

/** The System Administrator role always keeps every permission (prevents lock-out). */
export async function updateRolePermissionsAction(
  _previous: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  const admin = await requirePermission("admin:roles");
  const t = await getTranslations("admin.roles");
  const parsed = rolePermissionsSchema.safeParse(formDataToObject(formData));
  if (!parsed.success || parsed.data.roleKey === "system_admin")
    return failure(t("locked"));

  const role = await db.role.findUnique({
    where: { key: parsed.data.roleKey },
    select: {
      id: true,
      permissions: { select: { permission: { select: { key: true } } } },
    },
  });
  if (!role) return failure(t("error"));
  const permissionIds = await db.permission.findMany({
    where: { key: { in: parsed.data.permissions } },
    select: { id: true },
  });

  try {
    await db.$transaction([
      db.rolePermission.deleteMany({ where: { roleId: role.id } }),
      db.rolePermission.createMany({
        data: permissionIds.map(({ id }) => ({ roleId: role.id, permissionId: id })),
      }),
    ]);
    const before = role.permissions.map((p) => p.permission.key);
    await writeAudit({
      actorId: admin.id,
      action: "role.permissions",
      entityType: "Role",
      entityId: role.id,
      metadata: {
        role: parsed.data.roleKey,
        added: parsed.data.permissions.filter((key) => !before.includes(key)),
        removed: before.filter((key) => !parsed.data.permissions.includes(key)),
      },
    });
    revalidatePath("/admin/roles");
    return success(undefined);
  } catch (error: unknown) {
    logger.error("admin.roles.update_failed", error);
    return failure(t("error"));
  }
}

// ───────────────────────────── Departments ─────────────────────────────

const departmentSchema = z.object({
  departmentId: z.string().optional(),
  name: z.string().trim().min(2).max(120),
  description: optionalText(2000),
  parentId: optionalText(40),
  headId: optionalText(40),
  email: z
    .string()
    .trim()
    .max(254)
    .transform((value) => (value === "" ? null : value.toLowerCase()))
    .pipe(z.string().email().nullable()),
  phoneExt: optionalText(10),
  sortOrder: z.coerce.number().int().min(0).max(9999).default(0),
  isActive: checkbox,
  kind: z.enum(DEPARTMENT_KINDS).default("UNIT"),
  isStaff: checkbox,
  reportsTo: z
    .union([z.enum(ORG_POSITIONS), z.literal("")])
    .default("")
    .transform((value) => (value === "" ? null : value)),
});

export async function saveDepartmentAction(
  _previous: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  const admin = await requirePermission("departments:manage");
  const t = await getTranslations("admin.departments");
  const parsed = departmentSchema.safeParse(formDataToObject(formData));
  if (!parsed.success) return failure(t("invalid"), zodFieldErrors(parsed.error));
  const { departmentId, ...fields } = parsed.data;
  // Only a top-level department reports to a position.
  const data = { ...fields, reportsTo: fields.parentId ? null : fields.reportsTo };
  if (departmentId && data.parentId === departmentId) {
    return failure(t("invalid"), { parentId: [t("selfParent")] });
  }
  if (departmentId && data.parentId) {
    const rows = await db.department.findMany({ select: { id: true, parentId: true } });
    const parents = new Map(rows.map((row) => [row.id, row.parentId]));
    if (createsCycle(departmentId, data.parentId, parents)) {
      return failure(t("invalid"), { parentId: [t("cycleParent")] });
    }
  }

  try {
    if (departmentId) {
      await db.department.update({ where: { id: departmentId }, data });
      translateAfterSave("department", departmentId);
      // Its people's cards show the department's name.
      await scheduleWalletSyncFor({ departmentId });
      await writeAudit({
        actorId: admin.id,
        action: "department.update",
        entityType: "Department",
        entityId: departmentId,
      });
    } else {
      const base = slugify(data.name);
      const taken = await db.department.findMany({
        where: { slug: { startsWith: base } },
        select: { slug: true },
      });
      const created = await db.department.create({
        data: { ...data, slug: uniqueSlug(base, new Set(taken.map((row) => row.slug))) },
        select: { id: true },
      });
      translateAfterSave("department", created.id);
      await writeAudit({
        actorId: admin.id,
        action: "department.create",
        entityType: "Department",
        entityId: created.id,
      });
    }
    revalidatePath("/admin/departments");
    revalidatePath("/departments");
  } catch (error: unknown) {
    logger.error("admin.departments.save_failed", error);
    return failure(t("error"));
  }
  redirect("/admin/departments");
}

// ───────────────────────────── Org chart positions ─────────────────────────────

const positionsSchema = z.object({
  MANAGING_DIRECTOR: optionalText(40),
  DEPUTY_DIRECTOR: optionalText(40),
});

/** Who holds the managing director and deputy executive director positions. */
export async function savePositionsAction(
  _previous: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  const admin = await requirePermission("departments:manage");
  const t = await getTranslations("admin.departments");
  const parsed = positionsSchema.safeParse(formDataToObject(formData));
  if (!parsed.success) return failure(t("invalid"), zodFieldErrors(parsed.error));
  try {
    const chosen = Object.values(parsed.data).filter((id): id is string => Boolean(id));
    const found = await db.user.count({ where: { id: { in: chosen }, deletedAt: null } });
    if (found !== new Set(chosen).size) return failure(t("invalid"));
    await savePositionHolders(admin.id, {
      MANAGING_DIRECTOR: parsed.data.MANAGING_DIRECTOR ?? null,
      DEPUTY_DIRECTOR: parsed.data.DEPUTY_DIRECTOR ?? null,
    });
    revalidatePath("/departments");
    revalidatePath("/admin/departments");
    return success(undefined);
  } catch (error: unknown) {
    logger.error("admin.org_positions.save_failed", error);
    return failure(t("error"));
  }
}

const chartNoteSchema = z.object({
  note: z.string().trim().max(CHART_NOTE_MAX_LENGTH).default(""),
});

/** The note shown under the org chart (the admin writes the whole text). */
export async function saveChartNoteAction(
  _previous: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  const admin = await requirePermission("departments:manage");
  const t = await getTranslations("admin.departments");
  const parsed = chartNoteSchema.safeParse(formDataToObject(formData));
  if (!parsed.success) return failure(t("invalid"), zodFieldErrors(parsed.error));
  try {
    await saveChartNote(admin.id, parsed.data.note);
    revalidatePath("/departments");
    revalidatePath("/admin/departments");
    return success(undefined);
  } catch (error: unknown) {
    logger.error("admin.org_chart_note.save_failed", error);
    return failure(t("error"));
  }
}

// ───────────────────────────── Settings ─────────────────────────────

export async function saveSettingsAction(
  _previous: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  const admin = await requirePermission("admin:settings");
  const t = await getTranslations("admin.settings");
  const raw = formDataToObject(formData);
  const values = Object.fromEntries(
    BOOLEAN_SETTING_KEYS.map((key) => [key, raw[key] === "on"]),
  ) as Record<(typeof BOOLEAN_SETTING_KEYS)[number], boolean>;
  try {
    await saveBooleanSettings(admin.id, values);
    revalidatePath("/", "layout");
    return success(undefined);
  } catch (error: unknown) {
    logger.error("admin.settings.save_failed", error);
    return failure(t("error"));
  }
}

/**
 * Deletes a department. Members and sub-departments are simply unlinked. It is
 * refused while news, documents, events or services are aimed at it: those
 * audience rows would be deleted with it and the content could become visible
 * to everyone.
 */
export async function deleteDepartmentAction(
  departmentId: string,
): Promise<ActionResult> {
  const admin = await requirePermission("departments:manage");
  const t = await getTranslations("admin.departments.delete");
  const where = { departmentId };
  const [articles, documents, events, services] = await Promise.all([
    db.articleAudience.count({ where }),
    db.documentAccessRule.count({ where }),
    db.eventAudience.count({ where }),
    db.serviceLinkVisibility.count({ where }),
  ]);
  const targeted = articles + documents + events + services;
  if (targeted > 0) {
    return failure(t("inUse", { articles, documents, events, services }));
  }

  try {
    // Found before the delete, which takes the department off its people.
    const walletCards = await walletCardIdsBefore({ departmentId });
    const department = await db.department.delete({
      where: { id: departmentId },
      select: { name: true },
    });
    await writeAudit({
      actorId: admin.id,
      action: "department.delete",
      entityType: "Department",
      entityId: departmentId,
      metadata: { name: department.name },
    });
    await scheduleWalletSync(...walletCards);
  } catch (error: unknown) {
    logger.error("admin.department_delete_failed", error);
    return failure(t("error"));
  }
  revalidatePath("/admin/departments");
  revalidatePath("/departments");
  revalidatePath("/directory");
  redirect("/admin/departments?deleted=1");
}

/** Which menu items everyone sees; the unticked ones are hidden. */
export async function saveNavSettingsAction(
  _previous: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  const admin = await requirePermission("admin:settings");
  const t = await getTranslations("admin.settings");
  const shown = formData
    .getAll("visible")
    .filter((v): v is string => typeof v === "string");
  const hidden = HIDEABLE_NAV_KEYS.filter((key) => !shown.includes(key));
  try {
    await saveHiddenNavItems(admin.id, hidden);
    revalidatePath("/", "layout");
    return success(undefined);
  } catch (error: unknown) {
    logger.error("admin.nav_settings.save_failed", error);
    return failure(t("error"));
  }
}

export async function saveBirthdaySettingsAction(
  _previous: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  const admin = await requirePermission("admin:settings");
  const t = await getTranslations("admin.settings");
  const parsed = birthdaySettingsSchema.safeParse(formDataToObject(formData));
  if (!parsed.success) return failure(t("error"), zodFieldErrors(parsed.error));
  await saveBirthdaySettings(admin.id, parsed.data);
  revalidatePath("/");
  revalidatePath("/admin/settings");
  return success(undefined);
}
