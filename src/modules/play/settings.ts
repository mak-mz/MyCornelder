import "server-only";
import { writeAudit } from "@/lib/audit";
import { db } from "@/lib/db";

/** CdM Play switches, stored in the shared Setting table (ADR-015). */
export const PLAY_SETTINGS = {
  "play.leaderboard.individual": true,
  "play.leaderboard.departments": true,
} as const;

export type PlaySettingKey = keyof typeof PLAY_SETTINGS;
const KEYS = Object.keys(PLAY_SETTINGS) as PlaySettingKey[];

export interface PlaySettings {
  individualLeaderboard: boolean;
  departmentLeaderboard: boolean;
}

export async function getPlaySettings(): Promise<PlaySettings> {
  const rows = await db.setting.findMany({ where: { key: { in: KEYS } } });
  const saved = new Map(rows.map((row) => [row.key, row.value]));
  const read = (key: PlaySettingKey): boolean => {
    const value = saved.get(key);
    return typeof value === "boolean" ? value : PLAY_SETTINGS[key];
  };
  return {
    individualLeaderboard: read("play.leaderboard.individual"),
    departmentLeaderboard: read("play.leaderboard.departments"),
  };
}

export async function savePlaySettings(
  actorId: string,
  values: PlaySettings,
): Promise<void> {
  const entries: [PlaySettingKey, boolean][] = [
    ["play.leaderboard.individual", values.individualLeaderboard],
    ["play.leaderboard.departments", values.departmentLeaderboard],
  ];
  await db.$transaction(
    entries.map(([key, value]) =>
      db.setting.upsert({
        where: { key },
        update: { value, updatedById: actorId },
        create: { key, value, updatedById: actorId },
      }),
    ),
  );
  await writeAudit({
    actorId,
    action: "play.settings.update",
    entityType: "Setting",
    metadata: { ...values },
  });
}
