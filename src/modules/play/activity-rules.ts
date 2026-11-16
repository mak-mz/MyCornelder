/**
 * Pure rules for automatic activity points (CdM Pulse → CdM Play ledger).
 * No database access here, so the rules are unit-tested directly.
 */

/** Scoring-rule keys seeded by the cdm_pulse migration. */
export const ACTIVITY_RULE_KEYS = [
  "pulse.post",
  "pulse.idea",
  "pulse.recognition_received",
  "pulse.event_attended",
] as const;
export type ActivityRuleKey = (typeof ACTIVITY_RULE_KEYS)[number];

/**
 * Maximum rewarded activities per employee, per rule, per Maputo day.
 * Anything beyond still works, it just earns nothing, so posting more is
 * never a way to climb the leaderboard.
 */
export const DEFAULT_DAILY_CAPS: Readonly<Record<ActivityRuleKey, number>> = {
  "pulse.post": 2,
  "pulse.idea": 2,
  "pulse.recognition_received": 3,
  "pulse.event_attended": 2,
};

/** Setting key holding administrator overrides of the daily caps. */
export const DAILY_CAPS_SETTING = "play.activity.dailyCaps";

export const MAX_DAILY_CAP = 50;

export function isActivityRuleKey(value: string): value is ActivityRuleKey {
  return (ACTIVITY_RULE_KEYS as readonly string[]).includes(value);
}

/** Stable, unique ledger key: one award per rule and subject. */
export function activityKey(rule: ActivityRuleKey, subjectId: string): string {
  if (!subjectId) throw new Error("activityKey: subjectId is required");
  return `${rule}:${subjectId}`;
}

/** Merges a saved override (untrusted JSON) over the defaults. */
export function resolveDailyCaps(saved: unknown): Record<ActivityRuleKey, number> {
  const caps = { ...DEFAULT_DAILY_CAPS };
  if (!saved || typeof saved !== "object" || Array.isArray(saved)) return caps;
  for (const [key, value] of Object.entries(saved as Record<string, unknown>)) {
    if (!isActivityRuleKey(key)) continue;
    if (typeof value !== "number" || !Number.isInteger(value)) continue;
    if (value < 0 || value > MAX_DAILY_CAP) continue;
    caps[key] = value;
  }
  return caps;
}

/** Maputo is UTC+2 all year (no daylight saving). */
const MAPUTO_OFFSET_MS = 2 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

/** UTC instants bounding the Maputo calendar day that contains `now`. */
export function maputoDayBounds(now: Date): { start: Date; end: Date } {
  const local = now.getTime() + MAPUTO_OFFSET_MS;
  const startLocal = Math.floor(local / DAY_MS) * DAY_MS;
  const start = new Date(startLocal - MAPUTO_OFFSET_MS);
  return { start, end: new Date(start.getTime() + DAY_MS) };
}

/** Reads the caps form: one whole number per rule, 0 (no points) to the maximum. */
export function dailyCapsFromForm(
  form: FormData,
): Record<ActivityRuleKey, number> | null {
  const caps = { ...DEFAULT_DAILY_CAPS };
  for (const rule of ACTIVITY_RULE_KEYS) {
    const raw = form.get(rule);
    const value = typeof raw === "string" && raw.trim() !== "" ? Number(raw) : NaN;
    if (!Number.isInteger(value) || value < 0 || value > MAX_DAILY_CAP) return null;
    caps[rule] = value;
  }
  return caps;
}
