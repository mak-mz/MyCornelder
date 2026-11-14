import "server-only";
import { writeAudit } from "@/lib/audit";
import { db } from "@/lib/db";

/** Administrator-controlled switches. Defaults apply until a value is saved. */
export const BOOLEAN_SETTINGS = {
  "feedback.allowAnonymous": true,
  "recognition.requireModeration": true,
  "dashboard.showCelebrations": true,
} as const;

export type BooleanSettingKey = keyof typeof BOOLEAN_SETTINGS;

export const BOOLEAN_SETTING_KEYS = Object.keys(BOOLEAN_SETTINGS) as BooleanSettingKey[];

export async function getBooleanSetting(key: BooleanSettingKey): Promise<boolean> {
  const row = await db.setting.findUnique({ where: { key } });
  return typeof row?.value === "boolean" ? row.value : BOOLEAN_SETTINGS[key];
}

export async function getAllBooleanSettings(): Promise<
  Record<BooleanSettingKey, boolean>
> {
  const rows = await db.setting.findMany({
    where: { key: { in: BOOLEAN_SETTING_KEYS } },
  });
  const saved = new Map(rows.map((row) => [row.key, row.value]));
  return Object.fromEntries(
    BOOLEAN_SETTING_KEYS.map((key) => {
      const value = saved.get(key);
      return [key, typeof value === "boolean" ? value : BOOLEAN_SETTINGS[key]];
    }),
  ) as Record<BooleanSettingKey, boolean>;
}

export async function saveBooleanSettings(
  actorId: string,
  values: Record<BooleanSettingKey, boolean>,
): Promise<void> {
  const before = await getAllBooleanSettings();
  await db.$transaction(
    BOOLEAN_SETTING_KEYS.map((key) =>
      db.setting.upsert({
        where: { key },
        update: { value: values[key], updatedById: actorId },
        create: { key, value: values[key], updatedById: actorId },
      }),
    ),
  );
  const changed = BOOLEAN_SETTING_KEYS.filter((key) => before[key] !== values[key]);
  if (changed.length > 0) {
    await writeAudit({
      actorId,
      action: "settings.update",
      entityType: "Setting",
      metadata: Object.fromEntries(changed.map((key) => [key, values[key]])),
    });
  }
}
