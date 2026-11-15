/** Automatic badge rules. Pure: the service gathers the stats and stores awards. */

export type BadgeCriterion =
  | "TOTAL_COMPLETIONS"
  | "CATEGORY_COMPLETIONS"
  | "TEAM_COMPLETIONS"
  | "ACTIVE_MONTHS"
  | "TOTAL_XP"
  | "MANUAL";

export const BADGE_CRITERIA: readonly BadgeCriterion[] = [
  "TOTAL_COMPLETIONS",
  "CATEGORY_COMPLETIONS",
  "TEAM_COMPLETIONS",
  "ACTIVE_MONTHS",
  "TOTAL_XP",
  "MANUAL",
];

export interface BadgeRule {
  id: string;
  criterion: BadgeCriterion;
  threshold: number;
  categoryId: string | null;
  isActive: boolean;
}

/** An employee's validated activity, as counted for badges. */
export interface ActivityStats {
  totalCompletions: number;
  completionsByCategory: Readonly<Record<string, number>>;
  teamCompletions: number;
  /** Distinct "YYYY-MM" months with at least one validated challenge. */
  activeMonths: number;
  totalXp: number;
}

export function meetsCriterion(rule: BadgeRule, stats: ActivityStats): boolean {
  switch (rule.criterion) {
    case "TOTAL_COMPLETIONS":
      return stats.totalCompletions >= rule.threshold;
    case "CATEGORY_COMPLETIONS":
      return (
        rule.categoryId !== null &&
        (stats.completionsByCategory[rule.categoryId] ?? 0) >= rule.threshold
      );
    case "TEAM_COMPLETIONS":
      return stats.teamCompletions >= rule.threshold;
    case "ACTIVE_MONTHS":
      return stats.activeMonths >= rule.threshold;
    case "TOTAL_XP":
      return stats.totalXp >= rule.threshold;
    case "MANUAL":
      return false;
    default:
      return false;
  }
}

/** Active badges the employee now qualifies for and does not hold yet. */
export function newlyEarnedBadgeIds(
  rules: readonly BadgeRule[],
  stats: ActivityStats,
  alreadyEarned: ReadonlySet<string>,
): string[] {
  return rules
    .filter((rule) => rule.isActive && !alreadyEarned.has(rule.id))
    .filter((rule) => meetsCriterion(rule, stats))
    .map((rule) => rule.id);
}

/** Builds stats from validated completions (date, category, scope). */
export function statsFromCompletions(
  completions: readonly { completedAt: Date; categoryId: string; isTeam: boolean }[],
  totalXp: number,
  monthKey: (date: Date) => string,
): ActivityStats {
  const completionsByCategory = completions.reduce<Record<string, number>>(
    (acc, item) => ({ ...acc, [item.categoryId]: (acc[item.categoryId] ?? 0) + 1 }),
    {},
  );
  return {
    totalCompletions: completions.length,
    completionsByCategory,
    teamCompletions: completions.filter((item) => item.isTeam).length,
    activeMonths: new Set(completions.map((item) => monthKey(item.completedAt))).size,
    totalXp,
  };
}
