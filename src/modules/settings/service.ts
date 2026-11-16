import "server-only";
import { z } from "zod";
import { writeAudit } from "@/lib/audit";
import { db } from "@/lib/db";
import { type NavLabelKey, parseHiddenNav } from "@/components/layout/nav-items";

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

const HIDDEN_NAV_KEY = "nav.hidden";

/** Menu items an administrator has hidden for everyone. */
export async function getHiddenNavItems(): Promise<NavLabelKey[]> {
  const row = await db.setting.findUnique({ where: { key: HIDDEN_NAV_KEY } });
  return parseHiddenNav(row?.value);
}

export async function saveHiddenNavItems(
  actorId: string,
  hidden: readonly NavLabelKey[],
): Promise<void> {
  const value = [...hidden];
  await db.setting.upsert({
    where: { key: HIDDEN_NAV_KEY },
    update: { value, updatedById: actorId },
    create: { key: HIDDEN_NAV_KEY, value, updatedById: actorId },
  });
  await writeAudit({
    actorId,
    action: "settings.update",
    entityType: "Setting",
    metadata: { [HIDDEN_NAV_KEY]: value },
  });
}

/**
 * How often the birthday animation plays for each viewer: up to `times` per
 * `period`. "visit" plays it on every visit (times is ignored).
 */
export const BIRTHDAY_PERIODS = ["visit", "session", "day", "week"] as const;
export type BirthdayPeriod = (typeof BIRTHDAY_PERIODS)[number];
export const MAX_BIRTHDAY_TIMES = 10;

export const birthdaySettingsSchema = z.object({
  times: z.coerce.number().int().min(1).max(MAX_BIRTHDAY_TIMES),
  period: z.enum(BIRTHDAY_PERIODS),
});
export type BirthdaySettings = z.infer<typeof birthdaySettingsSchema>;

const BIRTHDAY_KEY = "birthday.celebration";
export const DEFAULT_BIRTHDAY_SETTINGS: BirthdaySettings = { times: 1, period: "day" };

export async function getBirthdaySettings(): Promise<BirthdaySettings> {
  const row = await db.setting.findUnique({ where: { key: BIRTHDAY_KEY } });
  const parsed = birthdaySettingsSchema.safeParse(row?.value);
  return parsed.success ? parsed.data : DEFAULT_BIRTHDAY_SETTINGS;
}

export async function saveBirthdaySettings(
  actorId: string,
  settings: BirthdaySettings,
): Promise<void> {
  await db.setting.upsert({
    where: { key: BIRTHDAY_KEY },
    update: { value: settings, updatedById: actorId },
    create: { key: BIRTHDAY_KEY, value: settings, updatedById: actorId },
  });
  await writeAudit({
    actorId,
    action: "settings.update",
    entityType: "Setting",
    metadata: { [BIRTHDAY_KEY]: settings },
  });
}
