/** Level progression, shared by the server and the pages. Pure: no I/O. */

export interface LevelDefinition {
  name: string;
  minimumXp: number;
  displayOrder: number;
  icon: string;
}

export interface LevelProgress<L extends LevelDefinition = LevelDefinition> {
  current: L;
  next: L | null;
  /** XP still needed for the next level (0 at the top level). */
  remaining: number;
  /** 0–100, progress from the current level's minimum to the next one. */
  percent: number;
}

const FALLBACK_LEVEL: LevelDefinition = {
  name: "Iniciante",
  minimumXp: 0,
  displayOrder: 1,
  icon: "sprout",
};

function byMinimumXp<L extends LevelDefinition>(levels: readonly L[]): L[] {
  return [...levels].sort((a, b) => a.minimumXp - b.minimumXp);
}

/** The highest level whose minimum is reached, and how far the next one is. */
export function levelProgress<L extends LevelDefinition>(
  totalXp: number,
  levels: readonly L[],
): LevelProgress<L> {
  const sorted = byMinimumXp(levels);
  const xp = Math.max(0, totalXp);
  const reachedIndex = sorted.reduce(
    (found, level, index) => (level.minimumXp <= xp ? index : found),
    0,
  );
  const current = (sorted[reachedIndex] ?? FALLBACK_LEVEL) as L;
  const next = sorted[reachedIndex + 1] ?? null;
  if (!next) return { current, next: null, remaining: 0, percent: 100 };

  const span = next.minimumXp - current.minimumXp;
  const gained = xp - current.minimumXp;
  const percent = span > 0 ? Math.min(100, Math.floor((gained / span) * 100)) : 100;
  return { current, next, remaining: next.minimumXp - xp, percent };
}

/** True when moving from `before` to `after` XP reaches a higher level. */
export function reachedNewLevel(
  before: number,
  after: number,
  levels: readonly LevelDefinition[],
): boolean {
  return (
    levelProgress(after, levels).current.displayOrder >
    levelProgress(before, levels).current.displayOrder
  );
}

/** Levels must start at 0 XP and have distinct, increasing thresholds. */
export function validateLevelLadder(levels: readonly LevelDefinition[]): string | null {
  if (levels.length === 0) return "empty";
  const sorted = byMinimumXp(levels);
  if (sorted[0]?.minimumXp !== 0) return "first_not_zero";
  const thresholds = new Set(sorted.map((level) => level.minimumXp));
  if (thresholds.size !== sorted.length) return "duplicate_threshold";
  return null;
}
